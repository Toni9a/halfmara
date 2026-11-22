#!/usr/bin/env python3
"""Prepare or explicitly import local HealthView history; never runs on import."""
import argparse
import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path('/Users/toni/healthview/data')
API = 'https://the-full-week.vercel.app'


def chunks(items, size):
    for index in range(0, len(items), size):
        yield items[index:index + size]


def main():
    parser = argparse.ArgumentParser(description='Prepare a one-off HealthView import; default is a dry run.')
    parser.add_argument('--execute', action='store_true', help='Actually upload records')
    parser.add_argument('--token-file', type=Path, help='Path to a private file containing a health sync token (required with --execute)')
    parser.add_argument('--archive-file', type=Path, help='Create JSON for the private Full Week archive importer')
    parser.add_argument('--readings-file', type=Path, help='Optional normalized JSON of dated weight, resting HR and body-fat readings')
    args = parser.parse_args()
    if args.archive_file and args.execute:
        parser.error('--archive-file and --execute are separate workflows')
    history = json.loads((ROOT / 'dashboard/history.json').read_text())['activities']
    workouts = []
    for item in history:
        try:
            start = datetime.fromisoformat(item['date'])
            if start.tzinfo is None:
                start = start.replace(tzinfo=ZoneInfo('Europe/London'))
            duration = round(item.get('elapsed_seconds') or item['moving_seconds'])
            if duration <= 0 or duration > 172800:
                raise ValueError('invalid duration')
            workouts.append({'id': 'strava:' + str(item['activity_id']), 'workoutType': item['type'],
                'localDate': start.astimezone(ZoneInfo('Europe/London')).date().isoformat(),
                'startDate': start.isoformat(), 'endDate': (start + timedelta(seconds=duration)).isoformat(),
                'durationSeconds': duration, 'distanceMeters': item.get('distance_m'),
                'activeCalories': item.get('calories'), 'sourceApp': 'Strava (HealthView import)',
                'averageHeartRate': item.get('average_hr'), 'maximumHeartRate': item.get('max_hr')})
        except (KeyError, TypeError, ValueError) as error:
            raise SystemExit(f'Invalid activity in source: {error}') from None
    daily = {}
    review = json.loads((ROOT / 'nutrition/nutrition-review-data-2026-09-29.json').read_text())
    for record in review['weight_records']:
        if record.get('weight_kg') is not None:
            daily.setdefault(record['date'], {'localDate': record['date']})['weightKg'] = record['weight_kg']
    nutrition = json.loads((ROOT / 'nutrition/daily-nutrition-through-2026-10-20.json').read_text())
    for record in nutrition['daily']:
        if not record.get('logged'): continue
        day = daily.setdefault(record['date'], {'localDate': record['date']})
        for source, target in [('calories','calories'),('protein_g','proteinG'),('carbs_g','carbsG'),('fat_g','fatG')]:
            if record.get(source) is not None: day[target] = record[source]
    print(f'Prepared {len(daily)} daily records and {len(workouts)} workouts; no data values displayed.')
    if args.archive_file:
        fuel = json.loads((ROOT / 'nutrition/fuel-daily-through-2026-10-20.json').read_text())
        for record in fuel['days']:
            if record.get('rhr') is not None:
                daily.setdefault(record['d'], {'localDate': record['d']})['restingHr'] = record['rhr']
        for record in review['body_fat_records']:
            if record.get('body_fat_pct') is not None:
                date = record['date']
                daily.setdefault(date, {'localDate': date})['bodyFatPercent'] = record['body_fat_pct']
        if args.readings_file:
            for record in json.loads(args.readings_file.read_text()):
                date = record['localDate']
                day = daily.setdefault(date, {'localDate': date})
                for key in ('weightKg', 'restingHr', 'bodyFatPercent'):
                    if record.get(key) is not None:
                        day[key] = record[key]

        split_fields = {
            'distance_km': 'distanceKm',
            'moving_seconds': 'movingSeconds',
            'pace_seconds_per_km': 'paceSecondsPerKm',
            'avg_hr': 'averageHeartRate',
            'max_hr': 'maximumHeartRate',
            'elevation_gain_m': 'elevationGainMeters',
        }
        for workout, activity in zip(workouts, history, strict=True):
            workout['title'] = activity['name'][:200]
            if activity.get('moving_seconds') is not None:
                workout['movingSeconds'] = activity['moving_seconds']
            workout['splits'] = [
                {target: split[source] for source, target in split_fields.items() if source in split}
                for split in activity.get('splits', [])
            ]
        fd = os.open(args.archive_file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, 'w') as output:
            json.dump({'days': list(daily.values()), 'workouts': workouts}, output, allow_nan=False)
        print(f'Private archive prepared: {len(daily)} dates and {len(workouts)} workouts.')
        return

    if not args.execute:
        print('Dry run only; nothing uploaded.')
        return
    if not args.token_file:
        parser.error('--token-file is required with --execute')
    token = args.token_file.read_text().strip()
    if not token: raise SystemExit('Token file is empty')
    for endpoint, key, rows, size in [('/api/health/daily','days',list(daily.values()),31),('/api/health/workouts','workouts',workouts,50)]:
        for batch in chunks(rows, size):
            req = Request(API + endpoint, data=json.dumps({key: batch}).encode(), method='POST', headers={'Authorization': 'Bearer ' + token, 'Content-Type':'application/json'})
            try:
                with urlopen(req, timeout=30) as response:
                    result = json.load(response)
                    if not result.get('ok'): raise SystemExit(f'{endpoint} did not confirm success')
            except (HTTPError, URLError) as error:
                raise SystemExit(f'Upload failed at {endpoint}: {type(error).__name__}; stop and investigate before retrying') from None
            print(f'{endpoint}: accepted batch of {len(batch)}')


if __name__ == '__main__':
    main()

FROM python:3.12-slim
ENV PORT=8080 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py trends.py ./
CMD ["python", "server.py"]

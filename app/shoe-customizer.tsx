"use client";

import { useRef, useState, type ChangeEvent } from "react";

export const DEFAULT_SHOE = "/training-shoe.webp";

export const shoeTones = [
  { id: "original", label: "Original", image: DEFAULT_SHOE },
  { id: "pink", label: "Pink", image: "/shoes/shoe-pink.webp" },
  { id: "red", label: "Red", image: "/shoes/shoe-red.webp" },
  { id: "black", label: "Black", image: "/shoes/shoe-black.webp" },
] as const;

export type ShoeTone = (typeof shoeTones)[number]["id"];

type ShoeCustomizerProps = {
  image: string;
  tone: ShoeTone;
  onImageChange: (image: string) => void;
  onToneChange: (tone: ShoeTone) => void;
};

const MAX_IMAGE_EDGE = 1100;
const BACKGROUND_TOLERANCE = 82;

function colorDistance(
  data: Uint8ClampedArray,
  index: number,
  red: number,
  green: number,
  blue: number,
) {
  const redDelta = data[index] - red;
  const greenDelta = data[index + 1] - green;
  const blueDelta = data[index + 2] - blue;
  return Math.sqrt(
    redDelta * redDelta +
      greenDelta * greenDelta +
      blueDelta * blueDelta,
  );
}

async function isolateShoe(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    bitmap.close();
    throw new Error("Canvas is unavailable.");
  }

  canvas.width = width;
  canvas.height = height;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imageData = context.getImageData(0, 0, width, height);
  const { data } = imageData;
  const cornerSize = Math.max(2, Math.round(Math.min(width, height) * 0.025));
  let red = 0;
  let green = 0;
  let blue = 0;
  let samples = 0;

  const sampleCorner = (startX: number, startY: number) => {
    for (let y = startY; y < startY + cornerSize; y += 1) {
      for (let x = startX; x < startX + cornerSize; x += 1) {
        const index = (y * width + x) * 4;
        red += data[index];
        green += data[index + 1];
        blue += data[index + 2];
        samples += 1;
      }
    }
  };

  sampleCorner(0, 0);
  sampleCorner(width - cornerSize, 0);
  sampleCorner(0, height - cornerSize);
  sampleCorner(width - cornerSize, height - cornerSize);

  red /= samples;
  green /= samples;
  blue /= samples;

  const queue = new Int32Array(width * height);
  const visited = new Uint8Array(width * height);
  let head = 0;
  let tail = 0;

  const addPixel = (pixel: number) => {
    if (visited[pixel]) return;
    visited[pixel] = 1;
    if (
      colorDistance(data, pixel * 4, red, green, blue) <=
      BACKGROUND_TOLERANCE
    ) {
      queue[tail] = pixel;
      tail += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    addPixel(x);
    addPixel((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    addPixel(y * width);
    addPixel(y * width + width - 1);
  }

  while (head < tail) {
    const pixel = queue[head];
    head += 1;
    data[pixel * 4 + 3] = 0;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x > 0) addPixel(pixel - 1);
    if (x < width - 1) addPixel(pixel + 1);
    if (y > 0) addPixel(pixel - width);
    if (y < height - 1) addPixel(pixel + width);
  }

  context.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/webp", 0.9);
}

export default function ShoeCustomizer({
  image,
  tone,
  onImageChange,
  onToneChange,
}: ShoeCustomizerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const usingDefault = image === DEFAULT_SHOE;

  const handlePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setStatus("Finding the shoe and clearing the background…");
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    try {
      const cutout = await isolateShoe(file);
      onImageChange(cutout);
      onToneChange("original");
      setStatus("Your shoe is ready.");
    } catch {
      setStatus("That photo could not be processed. Try a clearer background.");
    } finally {
      setIsProcessing(false);
      event.target.value = "";
    }
  };

  return (
    <div className="shoe-customizer">
      <div className="shoe-source-controls">
        <button
          className={usingDefault ? "is-selected" : ""}
          onClick={() => {
            onImageChange(DEFAULT_SHOE);
            onToneChange("original");
            setStatus("Using the default shoe.");
          }}
          type="button"
        >
          DEFAULT SHOE
        </button>
        <button
          disabled={isProcessing}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          {isProcessing ? "PROCESSING…" : "CHOOSE YOUR SHOE"}
        </button>
        <input
          ref={inputRef}
          accept="image/*"
          aria-label="Choose a shoe photo"
          className="shoe-file-input"
          onChange={handlePhoto}
          type="file"
        />
      </div>

      <div className="shoe-palette" aria-label="Shoe colour">
        {shoeTones.map((option) => (
          <button
            aria-label={`${option.label} shoe`}
            aria-pressed={tone === option.id}
            className={`shoe-swatch shoe-swatch-${option.id}`}
            key={option.id}
            onClick={() => {
              onToneChange(option.id);
              onImageChange(option.image);
              setStatus(`Using the ${option.label.toLocaleLowerCase("en-GB")} shoe.`);
            }}
            type="button"
          >
            <span>{option.label}</span>
          </button>
        ))}
      </div>

      <p aria-live="polite">
        {status || "For the cleanest cutout, use a plain contrasting background."}
      </p>
    </div>
  );
}

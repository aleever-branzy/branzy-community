import { useMemo } from "react";

const CLIP_PATH =
  "polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)";

const GREEN_GRADIENTS = [
  "from-[#4ade80] to-[#22c55e]", // ярко-зелёный
  "from-[#22c55e] to-[#86efac]", // мягкий зелёный
  "from-[#34d399] to-[#22c55e]", // мятный
];

const PURPLE_GRADIENTS = [
  "from-[#a855f7] to-[#6366f1]",
  "from-[#6366f1] to-[#a855f7]",
  "from-[#8b5cf6] to-[#ec4899]",
];

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function normalizePosition(position) {
  if (!position) return "center";
  return String(position).trim().toLowerCase().replace(/\s+/g, "-");
}

function getPositionRanges(position) {
  const pos = normalizePosition(position);
  const hasTop = pos.includes("top");
  const hasBottom = pos.includes("bottom");
  const hasLeft = pos.includes("left");
  const hasRight = pos.includes("right");

  const topRange = hasTop
    ? [0, 30]
    : hasBottom
      ? [70, 100]
      : [20, 80];

  const leftRange = hasLeft
    ? [0, 30]
    : hasRight
      ? [70, 100]
      : [20, 80];

  return { topRange, leftRange };
}

// ЛЕВОЕ ЗЕЛЁНОЕ ОБЛАКО
function generateLeftBlobConfig(positionRanges) {
  const ranges = positionRanges || getPositionRanges();
  const top = randomBetween(ranges.topRange[0], ranges.topRange[1]);
  const left = randomBetween(ranges.leftRange[0], ranges.leftRange[1]);

  const widthRem = randomBetween(30, 50);
  const heightRem = widthRem * randomBetween(0.5, 0.8);

  const rotation = randomBetween(-30, 30);
  const opacity = randomBetween(0.15, 0.35);

  return {
    style: {
      top: top + "%",
      left: left + "%",
      width: widthRem + "rem",
      height: heightRem + "rem",
      clipPath: CLIP_PATH,
      transform: "translate(-50%, -50%) rotate(" + rotation + "deg)",
      opacity: opacity,
    },
    gradientClass: pickRandom(GREEN_GRADIENTS),
  };
}

// ПРАВОЕ ФИОЛЕТОВОЕ ОБЛАКО
function generateRightBlobConfig(positionRanges) {
  const ranges = positionRanges || getPositionRanges();
  const top = randomBetween(ranges.topRange[0], ranges.topRange[1]);
  const left = randomBetween(ranges.leftRange[0], ranges.leftRange[1]);

  const widthRem = randomBetween(40, 70);
  const heightRem = widthRem * randomBetween(0.5, 0.8);

  const rotation = randomBetween(-40, 40);
  const opacity = randomBetween(0.15, 0.35);

  return {
    style: {
      top: top + "%",
      left: left + "%",
      width: widthRem + "rem",
      height: heightRem + "rem",
      clipPath: CLIP_PATH,
      transform: "translate(-50%, -50%) rotate(" + rotation + "deg)",
      opacity: opacity,
    },
    gradientClass: pickRandom(PURPLE_GRADIENTS),
  };
}

export function GradientBlobs({
  position = "center",
  allowOverflow = false,
  className = "",
}) {
  const blobs = useMemo(function () {
    const ranges = getPositionRanges(position);
    return [generateLeftBlobConfig(ranges), generateRightBlobConfig(ranges)];
  }, [position]);

  const overflowClass = allowOverflow ? "overflow-visible" : "overflow-hidden";

  return (
    <div
      aria-hidden="true"
      className={
        "pointer-events-none absolute inset-0 z-0 blur-3xl " +
        overflowClass +
        " " +
        className
      }
    >
      {blobs.map(function (blob, index) {
        return (
          <div
            key={index}
            style={blob.style}
            className={
              "absolute bg-linear-to-tr " +
              blob.gradientClass +
              " dark:opacity-40"
            }
          />
        );
      })}
    </div>
  );
}

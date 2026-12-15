import { useMemo } from "react";

const BASE_BLOB_POINTS = [
  [74.1, 44.1],
  [100.0, 61.6],
  [97.5, 26.9],
  [85.5, 0.1],
  [80.7, 2.0],
  [72.5, 32.5],
  [60.2, 62.4],
  [52.4, 68.1],
  [47.5, 58.3],
  [45.2, 34.5],
  [27.5, 76.7],
  [0.1, 64.9],
  [17.9, 100.0],
  [27.6, 76.8],
  [76.1, 97.7],
  [74.1, 44.1],
];

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function buildClipPathFromBase() {
  const centerX = 50;
  const centerY = 50;
  const stretchX = randomBetween(0.9, 1.16);
  const stretchY = randomBetween(0.88, 1.14);
  const jitterAmount = randomBetween(3.8, 6.4);

  const points = BASE_BLOB_POINTS.map(function (point) {
    const dx = point[0] - centerX;
    const dy = point[1] - centerY;
    const stretchedX = centerX + dx * stretchX;
    const stretchedY = centerY + dy * stretchY;
    const x = clamp(
      stretchedX + randomBetween(-jitterAmount, jitterAmount),
      0.1,
      100.0,
    );
    const y = clamp(
      stretchedY + randomBetween(-jitterAmount, jitterAmount),
      0.1,
      100.0,
    );
    return x.toFixed(1) + "% " + y.toFixed(1) + "%";
  });
  return "polygon(" + points.join(", ") + ")";
}

export default function GradientBlobsBottom({ shapeSeed }) {
  const blobStyle = useMemo(
    function () {
      const rotateDeg = randomBetween(-16, 16).toFixed(1);
      const scaleX = randomBetween(0.9, 1.14).toFixed(2);
      const scaleY = randomBetween(0.88, 1.14).toFixed(2);

      return {
        clipPath: buildClipPathFromBase(),
        transform:
          "rotate(" +
          rotateDeg +
          "deg) scaleX(" +
          scaleX +
          ") scaleY(" +
          scaleY +
          ")",
      };
    },
    [shapeSeed],
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 right-0 h-[16rem] w-[32rem] translate-x-1/3 translate-y-1/3 blur-2xl sm:h-[18rem] sm:w-[36rem]"
    >
      <div
        className="h-full w-full bg-gradient-to-tr from-emerald-400 via-cyan-400 to-indigo-500 opacity-25 dark:opacity-20"
        style={blobStyle}
      />
    </div>
  );
}

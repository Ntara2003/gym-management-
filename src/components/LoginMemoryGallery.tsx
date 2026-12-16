"use client";

const memories = [
  "GridArt_20260701_095051810.jpg",
  "IMG-20251006-WA0011.jpg",
  "IMG-20260526-WA0044.jpg",
  "IMG-20260526-WA0090.jpg",
  "IMG_3647.jpg",
  "InShot_20260207_112640625 (1).jpg",
  "InShot_20260207_112640625.jpg",
  "InShot_20260207_112928816.jpg",
  "InShot_20260207_113222361.jpg",
  "InShot_20260207_113249528.jpg",
  "InShot_20260228_071321803.jpg",
  "InShot_20260228_072057354.jpg",
  "InShot_20260228_072241621.jpg",
  "InShot_20260320_141257787.jpg",
  "InShot_20260501_083653727.jpg",
  "InShot_20260526_001801980.jpg",
  "InShot_20260611_130733314.jpg",
  "InShot_20260701_094652770.jpg",
  "InShot_20260710_154309954.jpg",
  "InShot_20260710_154506016.jpg",
  "InShot_20260810_232904987.jpg",
  "InShot_20260818_202851787.jpg",
];

export function LoginMemoryGallery() {
  return (
    <div className="grid grid-cols-4 items-center gap-3 sm:grid-cols-5" aria-hidden="true">
      {memories.map((file, index) => (
        <div
          key={file}
          className="login-gallery-tile h-[76px] overflow-hidden rounded-2xl border border-white/10 bg-[#18181b] shadow-xl sm:h-[88px]"
          style={{ animationDelay: `${(index % 8) * -0.9}s` }}
        >
          <img
            src={`/${encodeURIComponent(file)}`}
            alt=""
            loading={index > 7 ? "lazy" : "eager"}
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = "/images.jpeg";
            }}
            className="h-full w-full object-cover"
          />
        </div>
      ))}
    </div>
  );
}

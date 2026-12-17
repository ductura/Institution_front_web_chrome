// Phosphor play and pause (fill, MIT), drawn in the button's colour; the transport's other glyphs are drawn on the same 256 grid.
export const PLAY_PATH = "M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z";
export const PAUSE_PATH = "M216,48V208a16,16,0,0,1-16,16H160a16,16,0,0,1-16-16V48a16,16,0,0,1,16-16h40A16,16,0,0,1,216,48ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Z";
/** A bar and a triangle pointing at it: to the first change (mirrored for the last). */
export const SKIP_BACK_PATH = "M48,40H72V216H48ZM208,56V200L96,128Z";
/** A triangle against a stem: one change back (mirrored for one forward). */
export const STEP_BACK_PATH = "M200,48V208L88,128Z";
/** An arrow turning back on itself: from the start again. */
export const RESTART_PATH = "M128,40a88,88,0,1,0,88,88h-24a64,64,0,1,1-18.74-45.26L152,104h64V40l-26.06,26.06A87.7,87.7,0,0,0,128,40Z";

export function Glyph({ path, size = 18, flip = false }: { path: string; size?: number; flip?: boolean }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 256 256" width={size} height={size} fill="currentColor" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d={path} />
    </svg>
  );
}

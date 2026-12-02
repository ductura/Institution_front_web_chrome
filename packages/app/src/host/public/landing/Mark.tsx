import type { SVGProps } from "react";

import styles from "./Mark.module.css";

// Lastopis: the sweep of the swallow's tail continues into the bowl of the D.
const swallow = `M75 91 C163 82 269 84 344 111 C392 126 406 134 427 166
  Q441 187 454 174 C481 149 499 138 526 151 L555 160 L525 177
  C510 203 490 240 457 262 C402 265 330 302 262 343
  C196 362 124 401 72 425 C161 358 224 331 262 307
  C307 277 317 259 299 236 L274 212 Q324 219 366 235
  C342 191 321 177 280 165 Q162 127 75 91 Z`;
const bowl = `M457 262 C515 271 554 309 554 371
  C554 467 466 545 340 550 C249 554 181 536 104 559
  C174 512 233 443 262 343 C330 302 402 265 457 262 Z
  M348 310 C368 302 388 291 408 295 C449 300 472 336 467 377
  C462 442 401 505 327 521 C283 529 237 523 202 528
  C265 474 320 386 348 310 Z`;
const feather = "M161 132 Q236 151 299 174 Q342 191 364 234 Q232 200 161 132 Z";

type Props = Omit<SVGProps<SVGSVGElement>, "viewBox" | "children"> & { flock?: boolean };

export function Mark({ flock = false, ...props }: Props) {
  return (
    <svg viewBox="62 77 504 494" aria-hidden="true" focusable="false" {...props}>
      {flock && (
        <g className={styles.flock}>
          <path className={styles.blue} d={swallow} />
          <path className={styles.paper} d={swallow} />
          <path className={styles.gold} d={swallow} />
        </g>
      )}
      <g className={flock ? styles.arrival : undefined}>
        <path className={styles.body} d={bowl + swallow} fillRule="evenodd" />
        <path className={styles.feather} d={feather} />
      </g>
    </svg>
  );
}

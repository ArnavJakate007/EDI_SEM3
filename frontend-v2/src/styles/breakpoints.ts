/** Breakpoints shared by scripts and the 3D scene. CSS media queries repeat these numbers (custom properties cannot be
 *  used inside @media); keep them in step with the table at the bottom of tokens.css. */
export const BREAKPOINTS = { phone: 699, tablet: 1000, wide: 1100, cinema: 1700 } as const;

export const PHONE_QUERY = `(max-width: ${BREAKPOINTS.phone}px)`;

/**
 * SonarMark (Dec 27 2026): the Walia ibex face, Sonar's mark across the app. The artwork is
 * the supplied one, only trimmed of its empty margin and resized (public/icons/sonar-ibex.webp,
 * 192px tall for a mark drawn at most 56px tall). Decorative: the control that holds it
 * carries the name.
 */
export function SonarMark({ size = 56, className = '' }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- one small fixed asset, already sized
    <img
      src="/icons/sonar-ibex.webp"
      alt=""
      width={Math.round((size * 177) / 192)}
      height={size}
      decoding="async"
      draggable={false}
      className={className || undefined}
    />
  );
}

export default SonarMark;

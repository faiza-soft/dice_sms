/**
 * A single curved transition — used once (Hero → Problem/Solution) so it
 * reads as a deliberate scene change, not a repeated decorative motif.
 */
export function SectionDivider({ fill = '#f8fafc' }: { fill?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 80"
      preserveAspectRatio="none"
      className="block h-12 w-full sm:h-16"
    >
      <path d="M0 80V32C240 8 480 0 720 8C960 16 1200 48 1440 32V80H0Z" fill={fill} />
    </svg>
  );
}

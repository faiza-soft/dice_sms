export function PasswordToggleIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path
          d="M2.5 10.5c1.6-3.4 4.4-5.3 7.5-5.3s5.9 1.9 7.5 5.3c-1.6 3.4-4.4 5.3-7.5 5.3s-5.9-1.9-7.5-5.3Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="10" cy="10.5" r="2.3" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        d="M2.5 10.5c1.6-3.4 4.4-5.3 7.5-5.3s5.9 1.9 7.5 5.3c-1.6 3.4-4.4 5.3-7.5 5.3s-5.9-1.9-7.5-5.3Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10.5" r="2.3" />
      <path d="M3 17 17 4" strokeLinecap="round" />
    </svg>
  );
}

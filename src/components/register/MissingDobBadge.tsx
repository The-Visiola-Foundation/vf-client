export function MissingDobBadge({
  missing,
}: {
  missing?: boolean | null;
}) {
  if (missing !== true) return null;

  return (
    <span
      title="Date of birth has not been provided"
      className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold leading-tight text-amber-800"
    >
      DOB missing
    </span>
  );
}

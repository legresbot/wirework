/** A field's name with the mark of what is needed: a star for the eye, a word for who hears it. ONLY presentation. */
export function Named({ title, needed }: { title: string; needed: boolean }) {
  if (!needed) return title;
  return (
    <span>
      {title}
      <span aria-hidden="true"> *</span>
      <span className="ww-heard"> (needed)</span>
    </span>
  );
}

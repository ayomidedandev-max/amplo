/** A person's round avatar: their photo, else the first letter of their name. */
export function UserAvatar({
  name,
  photo,
  size = 32,
  className = "",
}: {
  name: string;
  photo: string | null;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`avatar user-avatar ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      aria-hidden="true"
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" referrerPolicy="no-referrer" />
      ) : (
        (name || "?").charAt(0).toUpperCase()
      )}
    </span>
  );
}

/** A workspace's logo, or its first letter on a coloured square. */
export function WorkspaceIcon({ logo, name, size }: { logo: string | null; name: string; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: size * 0.42, borderRadius: size * 0.24 } : undefined;
  return logo ? (
    <span className="avatar square has-logo" style={style} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" />
    </span>
  ) : (
    <span className="avatar square" style={style} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || "S"}
    </span>
  );
}

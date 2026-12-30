export default function Icon({ name, size = 18 }) {
  return <span className="icon" style={{ fontSize: size }} aria-hidden="true">{name}</span>;
}

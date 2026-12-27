export default function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-32">
      <h2 className="mb-3 text-xl font-bold text-[#0b1f3a]">{title}</h2>
      {children}
    </section>
  );
}

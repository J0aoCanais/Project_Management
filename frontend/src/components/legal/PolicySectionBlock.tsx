import type { PolicySection } from "../../content/privacyPolicy";

interface Props {
  number: number;
  section: PolicySection;
}

/** Uma secção numerada da política, com parágrafos e lista opcional. */
function PolicySectionBlock({ number, section }: Props) {
  return (
    <section aria-labelledby={section.id} className="grid gap-2">
      <h2 id={section.id} className="text-sm font-bold text-ink">
        {number}. {section.title}
      </h2>
      {section.paragraphs.map((paragraph) => (
        <p key={paragraph} className="text-xs leading-relaxed text-ink">
          {paragraph}
        </p>
      ))}
      {section.items && (
        <ul className="m-0 grid list-disc gap-1 pl-5 text-xs leading-relaxed text-ink">
          {section.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default PolicySectionBlock;

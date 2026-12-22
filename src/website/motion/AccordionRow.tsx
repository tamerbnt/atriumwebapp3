import React, { useId } from 'react';

interface AccordionRowProps {
  question: string;
  answer: string;
  expanded: boolean;
  onToggle: () => void;
}

export const AccordionRow: React.FC<AccordionRowProps> = ({
  question,
  answer,
  expanded,
  onToggle,
}) => {
  const panelId = useId();
  return (
    <div className="k11">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span>{question}</span>
        <em aria-hidden="true">+</em>
      </button>
      <div id={panelId} className="acb">
        <div>
          <p>{answer}</p>
        </div>
      </div>
    </div>
  );
};

/** Starters when the review suggested none (F3-chat.md → 8). */
const DEFAULT_QUESTIONS = [
  'Which fix should I do first?',
  'How can I make my summary stronger?',
  'How do I add numbers to my bullet points?',
];

interface SuggestedQuestionsProps {
  questions: string[];
  disabled: boolean;
  onAsk: (question: string) => void;
}

/** Clickable starter questions under the review; a chip sends its question at once. */
export function SuggestedQuestions({ questions, disabled, onAsk }: SuggestedQuestionsProps) {
  const shown = questions.length > 0 ? questions : DEFAULT_QUESTIONS;
  return (
    <section className="suggestions" aria-labelledby="suggestions-title">
      <h2 id="suggestions-title" className="suggestions__title">
        Ask a follow-up question
      </h2>
      <ul className="suggestions__list">
        {shown.map((question) => (
          <li key={question}>
            <button
              type="button"
              className="chip"
              disabled={disabled}
              onClick={() => onAsk(question)}
            >
              {question}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

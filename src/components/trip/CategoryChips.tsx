const categories = [
  { label: 'Malls', query: 'Shopping malls in Karachi' },
  { label: 'Hospitals', query: 'Hospitals in Karachi' },
  { label: 'Universities', query: 'Universities in Karachi' },
  { label: 'Markets', query: 'Markets in Karachi' },
  { label: 'Restaurants', query: 'Restaurants in Karachi' },
];

type Props = {
  onPick: (query: string) => void;
  className?: string;
};

/** One-tap searches that fill the destination field with a place type. */
export default function CategoryChips({ onPick, className = '' }: Props) {
  return (
    <>
      {categories.map((category) => (
        <button
          key={category.label}
          type="button"
          className={`sp-chip ${className}`}
          onClick={() => onPick(category.query)}
        >
          {category.label}
        </button>
      ))}
    </>
  );
}

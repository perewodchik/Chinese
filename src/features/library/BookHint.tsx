import { Link } from 'react-router';
import { bookEntryOf, chapterSetId } from '../../domain/charBook';
import { paths } from '../../navigation/paths';

/**
 * What a book of characters read beside the app says of this one
 * (domain/charBook): a memory hint of the site's own, built from its parts,
 * the example words the book lists, and where in the book it is — a link to
 * that chapter's set, so the page in the book and the page here are one step
 * apart. Nothing when no book teaches it.
 */
export function BookHint({ char }: { char: string }) {
  const found = bookEntryOf(char);
  if (!found) return null;
  const { book, entry } = found;
  return (
    <div className="hint" style={{ marginTop: 10, display: 'grid', gap: 6 }}>
      <span>{entry.hint}</span>
      {entry.words.length > 0 && (
        <span>
          {entry.words.map((w, i) => (
            <span key={w.w}>
              {i > 0 && ', '}
              <span className="hanzi">{w.w}</span> <span style={{ color: 'var(--py)' }}>{w.py}</span> {w.en}
            </span>
          ))}
        </span>
      )}
      <Link className="small" to={paths.librarySet(chapterSetId(book, entry.ch))}>
        {book.title}, chapter {entry.ch}, page {entry.page}
      </Link>
    </div>
  );
}

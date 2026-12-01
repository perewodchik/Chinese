import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { paths } from '../../navigation/paths';
import { useQuery } from '../../navigation/query';
import { Icon } from '../../ui/Icon';
import { useTitle } from '../../ui/useTitle';
import { useLibrary } from '../shared/library';
import { useWordKnowledge } from '../shared/useWordKnowledge';
import { commonWords, hundredOf, hundredsKnown, HUNDREDS } from './commonWords';
import { WordList } from './WordList';
import './wordlist.css';

/**
 * /library/common — the 1000 commonest words, a hundred at a time (?h=2 for
 * the 101st to the 200th), each with the sentences that use it. The hundreds
 * run along the top, each with how much of it is known, so the one to work
 * on is the first not all green.
 *
 * States: a hundred all known, part known, none; a hundred chosen past the
 * words there are (it shows the first).
 */
export function CommonWordsPage() {
  useTitle('1000 commonest words');
  const lib = useLibrary();
  const know = useWordKnowledge();
  const [query, setQuery] = useQuery();
  const all = useMemo(() => commonWords(lib), [lib]);
  const { shares } = useMemo(() => hundredsKnown(all, know), [all, know]);
  const asked = Number(query.get('h')) - 1;
  const h = Number.isInteger(asked) && asked >= 0 && asked < HUNDREDS ? asked : 0;
  const words = useMemo(() => hundredOf(all, h).map((w) => ({ w: w.w, py: w.py, d: w.d, n: w.top, ex: w.ex })), [all, h]);
  const strip = useRef<HTMLDivElement>(null);
  // The hundred open now in sight along the strip, on opening and on choosing another.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [h]);

  return (
    <div className="common-page">
      <div className="page-head">
        <Link className="back-link" to={paths.library()}>
          <Icon name="back" />
          Library
        </Link>
      </div>
      <h1 className="common-title">1000 commonest words</h1>
      <p className="lede common-lede">Most of what you read is made of these. Pick a hundred, then mark what you know.</p>
      <div className="common-hundreds" role="group" aria-label="Which hundred" ref={strip}>
        {shares.map((s, i) => (
          <button
            key={i}
            aria-pressed={i === h}
            onClick={() => setQuery('h', i ? String(i + 1) : '', '')}
            aria-label={`Words ${i * 100 + 1} to ${(i + 1) * 100}: ${s.known} of ${s.total} known`}
          >
            <span>
              {i * 100 + 1}–{(i + 1) * 100}
            </span>
            <i className="common-share" aria-hidden>
              <i style={{ width: `${Math.round(s.share * 100)}%` }} />
            </i>
          </button>
        ))}
      </div>
      <WordList words={words} where={`${h * 100 + 1}–${(h + 1) * 100}`} resetKey={String(h)} />
    </div>
  );
}

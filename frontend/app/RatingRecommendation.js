'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { formatRating } from './ratings.mjs';
import { analysisLabels, initialSelection, ratingsToApply } from './ratingRecommendation.mjs';

const maxNoteLength = 2000;

export default function RatingRecommendation({ clubId, sportType, onApplied, onNotice }) {
  const dialog = useRef(null);
  const request = useRef(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('idle');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const busy = status === 'loading' || status === 'saving';

  useEffect(() => {
    if (status !== 'loading') return;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => () => request.current?.abort(), []);

  function open() {
    setStatus('idle'); setResult(null); setSelected([]); setError(''); setElapsed(0);
    dialog.current.showModal();
  }

  function close() {
    if (status === 'saving') return;
    request.current?.abort();
    request.current = null;
    setStatus('idle');
    dialog.current.close();
  }

  async function recommend() {
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setStatus('loading'); setError(''); setElapsed(0);
    try {
      const response = await api(`/api/clubs/${clubId}/rating-recommendations`, {
        method: 'POST', body: JSON.stringify({ note: note.trim() || null }), signal: controller.signal,
      });
      if (request.current !== controller) return;
      setResult(response); setSelected(initialSelection(response.recommendations)); setStatus('result');
    } catch (failure) {
      if (controller.signal.aborted || request.current !== controller) return;
      setError(failure.message); setStatus('idle');
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  async function apply() {
    const ratings = ratingsToApply(result.recommendations, selected);
    if (!ratings.length) return;
    setStatus('saving'); setError('');
    try {
      const updated = await api(`/api/clubs/${clubId}/members/ratings`, { method: 'PATCH', body: JSON.stringify({ ratings }) });
      onApplied(updated);
      dialog.current.close();
      setStatus('idle');
      onNotice(`${updated.length}명의 능력치를 반영했습니다.`);
    } catch (failure) {
      setError(failure.message); setStatus('result');
    }
  }

  const toggle = memberId => setSelected(ids => ids.includes(memberId) ? ids.filter(id => id !== memberId) : [...ids, memberId]);
  const applicable = result ? ratingsToApply(result.recommendations, selected).length : 0;

  return <>
    <button type="button" className="secondary import-button" onClick={open}>AI 능력치 추천</button>
    <dialog ref={dialog} className="modal rating-recommendation" aria-labelledby="rating-recommendation-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="modal-heading">
        <div><div className="eyebrow blue">AI RATING CHECK</div><h2 id="rating-recommendation-title">AI 능력치 추천</h2></div>
        <button type="button" className="close" aria-label="닫기" disabled={status === 'saving'} onClick={close}>×</button>
      </div>

      {(status === 'idle' || status === 'loading') && <>
        <p className="help">기록지가 등록된 경기 중 최근 경기 최대 3개를 근거로 선수별 능력치를 추천합니다. 추천은 선택해서 반영하기 전까지 저장되지 않습니다.</p>
        <label>추가 메모 <small>선택</small>
          <textarea maxLength={maxNoteLength} value={note} disabled={busy} onChange={event => setNote(event.target.value)}
            placeholder="예: 민수는 최근 수비가 좋아졌어요. 지훈은 부상으로 2경기를 쉬었어요." />
        </label>
        <p className="help">분석을 위해 기록지 내용, 경기 당시 팀 구성과 메모, 활동 중인 선수의 이름·포지션·능력치, 추가 메모가 Anthropic의 Claude로 전송됩니다. 나이와 추가 사항은 보내지 않습니다.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {status === 'loading' && <div className="generation-progress" role="status">
          <strong>기록지를 분석하고 있어요.</strong>
          <p className="help">{elapsed < 60000 ? '기록지 양에 따라 1~2분 걸릴 수 있어요.' : '조금만 더 기다려 주세요.'}</p>
        </div>}
        <button type="button" className="primary bottom-action" disabled={busy} onClick={recommend}>{status === 'loading' ? '분석 중…' : '추천 받기'}</button>
      </>}

      {(status === 'result' || status === 'saving') && result && <>
        <section className="recommendation-sources" aria-label="분석한 기록지">
          {result.sources.map(source => <div key={source.matchId}>
            <strong>{new Date(source.playedAt).toLocaleDateString('ko-KR')}</strong> {source.fileName}
            <small className={source.analysis === 'FULL' ? '' : 'warning'}> · {analysisLabels[source.analysis]}</small>
          </div>)}
        </section>
        {result.summary && <p className="help">{result.summary}</p>}
        {result.recommendations.length === 0
          ? <div className="empty">기록지에서 능력치를 판단할 근거를 찾지 못했어요.</div>
          : <div className="stack compact">{result.recommendations.map(item => {
            const unchanged = item.recommendedRating === item.currentRating;
            return <label key={item.memberId} className={`recommendation-card ${unchanged ? 'unchanged' : ''}`}>
              <input type="checkbox" disabled={unchanged || status === 'saving'} checked={!unchanged && selected.includes(item.memberId)} onChange={() => toggle(item.memberId)} />
              <span>
                <strong>{item.name} <small>{item.position}</small></strong>
                <span className="recommendation-change">{formatRating(item.currentRating, sportType)} → <b>{formatRating(item.recommendedRating, sportType)}</b>{unchanged && ' (변경 없음)'}</span>
                <small>{item.reason}</small>
              </span>
            </label>;
          })}</div>}
        <p className="help recommendation-disclaimer">능력 추정치는 AI의 의견입니다. 기록지에 보이지 않는 부분들도 고려해주세요!</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="button-row">
          <button type="button" className="secondary" disabled={status === 'saving'} onClick={() => { setStatus('idle'); setResult(null); }}>다시 추천</button>
          <button type="button" className="primary" disabled={status === 'saving' || applicable === 0} onClick={apply}>{status === 'saving' ? '반영 중…' : `${applicable}명 반영`}</button>
        </div>
      </>}
    </dialog>
  </>;
}

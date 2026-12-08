'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { guestRecordSheet } from './guestRecordSheet';

const accept = '.xlsx,.xlsm,.xls,.jpg,.jpeg,.png,.webp';
const workbookExtension = /\.xls[xm]?$/i;

async function fetchSheet(path, signal) {
  const response = await fetch(path, { signal, credentials: 'same-origin', cache: 'no-store' });
  if (response.status === 204) return null;
  if (response.status === 401) throw new Error('로그인 세션이 만료됐어요. 다시 로그인해 주세요.');
  if (response.status === 403) throw new Error('이 경기 기록지를 열람할 권한이 없어요.');
  if (response.status === 404) throw new Error('서버에서 경기 기록지 경로를 찾을 수 없어요 (404).');
  if (!response.ok) throw new Error(`서버에서 기록지를 불러오지 못했어요 (${response.status}).`);
  const encoded = response.headers.get('Content-Disposition')?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const blob = await response.blob();
  return new File([blob], encoded ? decodeURIComponent(encoded) : '경기 기록지', { type: blob.type });
}

function WorkbookPreview({ file }) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    const worker = new Worker(new URL('./recordSheet.worker.js', import.meta.url));
    const finish = result => { clearTimeout(timer); worker.terminate(); setPreview(result); };
    const fail = () => finish({ error: '미리보기를 열 수 없어요. 원본을 내려받아 확인해 주세요.' });
    const timer = setTimeout(fail, 15000);
    worker.onmessage = event => finish(event.data);
    worker.onerror = fail;
    worker.postMessage({ file, sheetIndex });
    return () => { clearTimeout(timer); worker.terminate(); };
  }, [file, sheetIndex]);
  if (!preview || preview.error) return <p role="status">{preview?.error || '엑셀을 읽고 있어요…'}</p>;
  return <>
    {preview.names.length > 1 && <label>워크시트 <select value={sheetIndex} onChange={event => {
      setSheetIndex(Number(event.target.value)); setPreview(null);
    }}>{preview.names.map((name, index) => <option key={name} value={index}>{name}</option>)}</select></label>}
    {preview.rows.length ? <div className="sheet-table" tabIndex={0} aria-label="엑셀 미리보기">
      <table><tbody>{preview.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table>
    </div> : <p>표시할 셀이 없어요.</p>}
    <small>미리보기는 시트당 최대 200행, 32열까지 표시해요.</small>
  </>;
}

function OriginalFile({ file }) {
  const download = useRef(null);
  const photo = useRef(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    download.current.href = objectUrl;
    if (photo.current) photo.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, expanded]);
  return <>
    <strong className="sheet-name">{file.name}</strong>
    <div className="sheet-actions">
      <button type="button" className="text-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '기록지 닫기' : '기록지 열기'}
      </button>
      <a ref={download} download={file.name}>원본 다운로드</a>
    </div>
    {expanded && (workbookExtension.test(file.name) ? <WorkbookPreview file={file} /> :
      /* eslint-disable-next-line @next/next/no-img-element -- local original, backed by a revocable blob URL */
      <img ref={photo} className="sheet-photo" alt="경기 기록지 원본" />)}
  </>;
}

export default function MatchRecordSheet({ clubId, matchId, guest, canEdit, onNotice }) {
  const [file, setFile] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pendingRead = useRef(null);
  const path = `/api/clubs/${clubId}/matches/${matchId}/record-sheet`;
  useEffect(() => {
    const controller = new AbortController();
    pendingRead.current = controller;
    async function load() {
      try {
        const original = guest ? await guestRecordSheet(clubId, matchId) : await fetchSheet(path, controller.signal);
        if (!controller.signal.aborted) setFile(original);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(guest ? '브라우저 저장 공간에서 기록지를 읽을 수 없어요.'
            : failure instanceof TypeError ? '기록지 서버에 연결할 수 없어요. 네트워크 연결을 확인해 주세요.' : failure.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [attempt, clubId, guest, matchId, path]);

  async function save(event) {
    event.preventDefault();
    if (!selected || saving) return;
    const form = event.currentTarget;
    if (!(workbookExtension.test(selected.name) || /\.(jpe?g|png|webp)$/i.test(selected.name)) || !selected.size || selected.size > 4 * 1024 * 1024) {
      onNotice('4MB 이하의 엑셀 또는 사진 파일을 선택해 주세요.'); return;
    }
    setSaving(true); setSaveError('');
    try {
      if (guest) await guestRecordSheet(clubId, matchId, selected);
      else {
        const body = new FormData();
        body.append('file', selected);
        await api(path, { method: 'PUT', body });
      }
      pendingRead.current?.abort();
      setLoading(false); setError('');
      setFile(selected); setSelected(null); form.reset();
      onNotice('경기 기록지를 저장했어요.');
    } catch (failure) {
      const message = guest ? '기록지를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'
        : failure instanceof TypeError ? '기록지 서버에 연결할 수 없어요. 네트워크 연결을 확인해 주세요.' : failure.message;
      setSaveError(message);
      onNotice(message);
    } finally { setSaving(false); }
  }

  return <section className="record-sheet" aria-labelledby="record-sheet-title">
    <h2 id="record-sheet-title">경기 기록지</h2>
    {loading ? <p role="status">기록지를 불러오는 중…</p> : error ? <p role="status">{error} <button type="button" className="text-button" disabled={saving} onClick={() => {
      setError(''); setLoading(true); setAttempt(value => value + 1);
    }}>다시 시도</button></p> : file ? <OriginalFile key={`${file.name}-${file.lastModified}`} file={file} /> : <p>등록된 기록지가 없어요.</p>}
    {canEdit && <form onSubmit={save}>
      <label>엑셀 또는 사진 <small>· XLSX, XLSM, XLS, JPG, PNG, WebP · 최대 4MB</small>
        <input type="file" accept={accept} disabled={saving} onChange={event => {
          setSelected(event.target.files[0] ?? null); setSaveError('');
        }} />
      </label>
      {selected && (loading || error) && <small>이미 등록된 기록지가 있으면 선택한 파일로 교체됩니다.</small>}
      {saveError && <p role="alert" className="error">{saveError}</p>}
      <button type="submit" className="secondary" disabled={!selected || saving}>
        {saving ? '저장 중…' : file ? '기록지 교체' : loading || error ? '기록지 저장' : '기록지 등록'}
      </button>
    </form>}
  </section>;
}

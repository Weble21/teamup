import { useRef } from 'react';

export default function RemoveMemberButton({ name, guest, busy, error, onRemove }) {
  const dialog = useRef(null);
  return <>
    <button type="button" className="text-button danger-text remove-member-button" disabled={busy}
      onClick={() => dialog.current.showModal()}>회원 삭제</button>
    <dialog ref={dialog} className="modal alert-dialog" aria-labelledby="remove-member-title"
      aria-describedby="remove-member-description" onCancel={event => { if (busy) event.preventDefault(); }}>
      <h2 id="remove-member-title">{name}님을 삭제할까요?</h2>
      <p id="remove-member-description">이 회원을 선수 명단에서 삭제합니다. {guest ? '' : '연결된 계정은 이 모임에 접근할 수 없게 됩니다. '}이전 경기 기록은 유지됩니다.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="button-row">
        <button type="button" className="secondary" disabled={busy} onClick={() => dialog.current.close()}>취소</button>
        <button type="button" className="primary danger-action" disabled={busy} onClick={onRemove}>{busy ? '삭제 중…' : '회원 삭제'}</button>
      </div>
    </dialog>
  </>;
}

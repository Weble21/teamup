import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSelection, mergeUpdatedMembers, ratingsToApply } from '../app/ratingRecommendation.mjs';

const recommendations = [
  { memberId: 1, currentRating: 50, recommendedRating: 70 },
  { memberId: 2, currentRating: 40, recommendedRating: 40 },
  { memberId: 3, currentRating: 55, recommendedRating: 30 },
];

test('점수가 바뀌는 추천만 처음부터 선택한다', () => {
  assert.deepEqual(initialSelection(recommendations), [1, 3]);
});

test('선택한 추천 중 실제로 바뀌는 점수만 저장 요청에 담는다', () => {
  assert.deepEqual(ratingsToApply(recommendations, [1, 2]), [{ memberId: 1, rating: 70 }]);
  assert.deepEqual(ratingsToApply(recommendations, []), []);
});

test('저장 응답의 능력치만 기존 회원 정보에 반영한다', () => {
  const members = [{ id: 1, name: 'A', rating: 50, notes: '메모' }, { id: 2, name: 'B', rating: 40 }];
  assert.deepEqual(mergeUpdatedMembers(members, [{ id: 1, rating: 70 }]),
    [{ id: 1, name: 'A', rating: 70, notes: '메모' }, { id: 2, name: 'B', rating: 40 }]);
});

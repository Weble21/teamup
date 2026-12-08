export const analysisLabels = { FULL: '분석함', PARTIAL: '일부만 분석', UNREADABLE: '읽을 수 없음' };

/** Recommendations that would change a rating start selected; unchanged ones cannot be applied. */
export function initialSelection(recommendations) {
  return recommendations.filter(item => item.recommendedRating !== item.currentRating).map(item => item.memberId);
}

export function ratingsToApply(recommendations, selectedIds) {
  const selected = new Set(selectedIds);
  return recommendations
    .filter(item => selected.has(item.memberId) && item.recommendedRating !== item.currentRating)
    .map(item => ({ memberId: item.memberId, rating: item.recommendedRating }));
}

export function mergeUpdatedMembers(members, updated) {
  const ratings = new Map(updated.map(member => [member.id, member.rating]));
  return members.map(member => ratings.has(member.id) ? { ...member, rating: ratings.get(member.id) } : member);
}

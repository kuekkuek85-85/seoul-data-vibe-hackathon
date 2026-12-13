/**
 * 행사는 주소로 고른다.
 *  /training, /training/admin, /training/judge, /training/screen  -> 교사 연수 행사 (slug 'training')
 *  그 밖의 주소                                                     -> 12/5 해커톤 행사 (slug 'main')
 * 한 번 페이지를 열면 그 탭은 끝까지 같은 행사를 본다.
 */
export const TRAINING_BASE = "/training";

export const isTrainingPath = () => location.pathname === TRAINING_BASE || location.pathname.startsWith(`${TRAINING_BASE}/`);

export const EVENT_SLUG = isTrainingPath() ? "training" : "main";

/** 이 행사의 주소 앞부분. 해커톤은 "", 연수는 "/training" */
export const BASE = isTrainingPath() ? TRAINING_BASE : "";

/** 이 행사 안의 주소 (예: path("/screen") -> "/training/screen") */
export const path = (p: string) => `${BASE}${p}`;

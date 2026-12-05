// 退避していた配列の要素を、記録した並びに沿って元の位置へ戻すための位置の計算。
// isTarget は戻す要素（と、記録した並びの中のその要素）を見分ける。
import { deepEqualLoose } from './nestedValue';

/**
 * moving の各要素の挿入位置（current の何番目の要素の直前か）を返す。
 * order（記録した並び）の isTarget 以外の要素を current の要素と先頭から順に対応付け、order にある isTarget の要素ごとに、
 * order で手前にある要素のうち current に残っている最も近いものの直後へ置く。手前に残っている要素が無ければ、
 * order の先頭にあった要素は先頭へ、それ以外は後ろにある要素のうち current に残っている最も近いものの直前へ置き、
 * それも無ければ末尾へ置く。order が配列でない（記録が無い）ときは末尾へ置き、order にある isTarget の要素より
 * moving が多い分は、order の最後の isTarget の要素と同じ位置へ続ける。
 */
export function insertionPoints(
    current: readonly unknown[],
    moving: readonly unknown[],
    order: unknown,
    isTarget: (item: unknown) => boolean
): number[] {
    if (!Array.isArray(order)) return moving.map(() => current.length);
    // order の各要素に対応する current の位置（isTarget の要素と、current に残っていない要素は -1）
    const matched: number[] = [];
    let from = 0;
    for (const item of order) {
        const index = isTarget(item)
            ? -1
            : current.findIndex((candidate, i) => i >= from && deepEqualLoose(candidate, item));
        matched.push(index);
        if (index >= 0) from = index + 1;
    }
    // order にある isTarget の要素ごとの挿入位置（current の何番目の要素の直前か）
    const points: number[] = [];
    order.forEach((item, k) => {
        if (!isTarget(item)) return;
        const before = matched.slice(0, k).filter(index => index >= 0);
        if (before.length > 0) points.push(before[before.length - 1] + 1);
        else if (order.slice(0, k).every(other => isTarget(other))) points.push(0);
        else points.push(matched.slice(k + 1).find(index => index >= 0) ?? current.length);
    });
    return moving.map((_, m) => points[Math.min(m, points.length - 1)] ?? current.length);
}

/** moving を insertionPoints の位置へ挿入した配列を返す。同じ位置の要素は moving の順に並ぶ。 */
export function insertByOrder(
    current: readonly unknown[],
    moving: readonly unknown[],
    order: unknown,
    isTarget: (item: unknown) => boolean
): unknown[] {
    const points = insertionPoints(current, moving, order, isTarget);
    const result: unknown[] = [];
    for (let i = 0; i <= current.length; i++) {
        moving.forEach((item, m) => {
            if (points[m] === i) result.push(item);
        });
        if (i < current.length) result.push(current[i]);
    }
    return result;
}

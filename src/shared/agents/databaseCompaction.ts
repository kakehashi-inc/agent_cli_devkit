import type { CleanupCandidateSpec } from './types';

/** クリーンアップ: データベースの空き領域を回収する候補のキー。 */
export const DATABASE_COMPACTION_CLEANUP_KEY = 'database-free-space';

/** データベースの空き領域を回収する候補の定義。location は対象のデータベースの場所。 */
export function databaseCompactionCandidate(location: string): CleanupCandidateSpec {
    return {
        key: DATABASE_COMPACTION_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location,
    };
}

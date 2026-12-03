export interface ISnomedConcept {
    id?: string;
    _id?: { $oid?: string };
    conceptId: string;
    term: string;
    fsn: string;
    semanticTag: string;
    refsetIds?: string[];
    noNominalizada?: boolean;
}

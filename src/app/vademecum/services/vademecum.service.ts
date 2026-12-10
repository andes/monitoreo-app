import { Injectable } from '@angular/core';
import { Server } from '@andes/shared';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { IVademecumEntry, IVademecumCatalogItem } from '../interfaces/IVademecum';

export interface IVademecumSearchParams {
    q?: string;
    action?: string;
    drug?: string;
    atc?: string;
    gtin?: string;
    snomed?: string;
    monodroga?: string;
    limit?: number;
    skip?: number;
}

@Injectable({ providedIn: 'root' })
export class VademecumService {
    private url = '/vademecum';

    constructor(private server: Server) { }

    searchMedications(params: IVademecumSearchParams): Observable<IVademecumEntry[]> {
        return this.server.get(`${this.url}/medications`, { params }).pipe(
            map((res: any) => (res && res.data) ? res.data : (Array.isArray(res) ? res : []))
        );
    }

    searchActions(params: { q?: string; limit?: number; skip?: number } = {}): Observable<IVademecumCatalogItem[]> {
        return this.server.get(`${this.url}/actions`, { params }).pipe(
            map((res: any) => (res && res.data) ? res.data : (Array.isArray(res) ? res : []))
        );
    }

    searchDrugs(params: { q?: string; limit?: number; skip?: number } = {}): Observable<IVademecumCatalogItem[]> {
        return this.server.get(`${this.url}/drugs`, { params }).pipe(
            map((res: any) => (res && res.data) ? res.data : (Array.isArray(res) ? res : []))
        );
    }
}

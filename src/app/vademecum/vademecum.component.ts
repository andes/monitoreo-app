import { AfterViewInit, Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Plex } from '@andes/plex';
import { IVademecumSearchParams, VademecumService } from './services/vademecum.service';
import { IVademecumEntry, IVademecumCatalogItem } from './interfaces/IVademecum';

interface ICatalogScrollState {
    query: string;
    skip: number;
    loading: boolean;
    finScroll: boolean;
}

@Component({
    selector: 'app-vademecum',
    templateUrl: './vademecum.component.html',
    styleUrls: ['./vademecum.component.scss']
})
export class VademecumComponent implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild('actionSelect') actionSelect: any;
    @ViewChild('drugSelect') drugSelect: any;

    private readonly limit = 20;
    private readonly catalogLimit = 20;
    private skip = 0;
    private searchSubscription: Subscription = null;
    private actionsState: ICatalogScrollState = { query: '', skip: 0, loading: false, finScroll: false };
    private drugsState: ICatalogScrollState = { query: '', skip: 0, loading: false, finScroll: false };
    private dropdownCleanups: Array<() => void> = [];

    public searchTerm = '';
    public selectedAction: IVademecumCatalogItem = null;
    public selectedDrug: IVademecumCatalogItem = null;
    public medicamentos: IVademecumEntry[] = [];
    public selectedItem: IVademecumEntry = null;
    public atributos: Array<{ label: string; key: string; value: string }> = [];
    public loading = false;
    public loadingMore = false;
    public finScroll = false;
    public searched = false;
    public hasBaseResults = false;
    public showFiltros = true;

    public filtros = this.createEmptyFiltros();

    public columns = [
        { key: 'nombre', label: 'Nombre Comercial / Presentación' },
        { key: 'droga', label: 'Droga (Genérico)' },
        { key: 'accion', label: 'Acción Terapéutica' },
        { key: 'precio', label: 'Precio' },
        { key: 'estado', label: 'Estado' }
    ];

    public get hayFiltrosActivos(): boolean {
        return Boolean(
            (this.filtros.atc && this.filtros.atc.trim()) ||
            (this.filtros.gtin && this.filtros.gtin.trim()) ||
            (this.filtros.snomed && this.filtros.snomed.trim()) ||
            (this.filtros.monodrogas && this.filtros.monodrogas.trim())
        );
    }

    public get tituloResultados(): string {
        return `Resultados (${this.medicamentos.length})`;
    }

    constructor(
        private vademecumService: VademecumService,
        private router: Router,
        private plex: Plex
    ) { }

    ngOnInit(): void {
        this.plex.updateTitle('ANDES | Vademécum');
    }

    ngAfterViewInit(): void {
        this.bindSelectScroll(this.actionSelect, 'actions');
        this.bindSelectScroll(this.drugSelect, 'drugs');
    }

    ngOnDestroy(): void {
        this.cancelarBusqueda();
        this.dropdownCleanups.forEach(fn => fn());
        this.dropdownCleanups = [];
    }

    public get puedeBuscar(): boolean {
        return Boolean(
            (this.searchTerm && this.searchTerm.trim()) ||
            this.selectedAction ||
            this.selectedDrug
        );
    }

    public loadActions(event): void {
        this.loadCatalogInitial(event, this.actionsState, (params) => this.vademecumService.searchActions(params));
    }

    public loadDrugs(event): void {
        this.loadCatalogInitial(event, this.drugsState, (params) => this.vademecumService.searchDrugs(params));
    }

    private loadCatalogInitial(
        event: any,
        state: ICatalogScrollState,
        fetcher: (params: { q?: string; limit: number; skip: number }) => any
    ): void {
        const query = event.query ? event.query.trim() : '';
        state.query = query;
        state.skip = 0;
        state.finScroll = false;
        state.loading = true;

        const params: { q?: string; limit: number; skip: number } = { limit: this.catalogLimit, skip: 0 };
        if (query) {
            params.q = query;
        }
        fetcher(params).subscribe(
            (data: IVademecumCatalogItem[]) => {
                const items = data || [];
                state.skip = items.length;
                state.finScroll = items.length < this.catalogLimit;
                state.loading = false;
                event.callback(items);
            },
            () => {
                state.loading = false;
                event.callback([]);
            }
        );
    }

    private bindSelectScroll(selectComp: any, type: 'actions' | 'drugs'): void {
        const selectize = selectComp && selectComp.selectize;
        const dropdownEl: HTMLElement = selectize && selectize.$dropdown_content && selectize.$dropdown_content[0];
        if (!dropdownEl) {
            return;
        }
        const onScroll = () => {
            if (dropdownEl.scrollTop + dropdownEl.clientHeight >= dropdownEl.scrollHeight - 20) {
                this.loadMoreCatalog(selectComp, dropdownEl, type);
            }
        };
        dropdownEl.addEventListener('scroll', onScroll, false);
        this.dropdownCleanups.push(() => dropdownEl.removeEventListener('scroll', onScroll, false));
    }

    private loadMoreCatalog(selectComp: any, dropdownEl: HTMLElement, type: 'actions' | 'drugs'): void {
        const state = type === 'actions' ? this.actionsState : this.drugsState;
        if (state.loading || state.finScroll) {
            return;
        }
        state.loading = true;

        const params: { q?: string; limit: number; skip: number } = {
            limit: this.catalogLimit,
            skip: state.skip
        };
        if (state.query) {
            params.q = state.query;
        }

        const request$ = type === 'actions'
            ? this.vademecumService.searchActions(params)
            : this.vademecumService.searchDrugs(params);

        request$.subscribe(
            (data: IVademecumCatalogItem[]) => {
                const items = data || [];
                state.skip += items.length;
                state.finScroll = items.length < this.catalogLimit;
                state.loading = false;

                if (items.length && selectComp && selectComp.selectize) {
                    const prevScrollTop = dropdownEl.scrollTop;
                    selectComp.joinOptions(items);
                    selectComp.selectize.addOption(items);
                    selectComp.selectize.refreshOptions(false);
                    dropdownEl.scrollTop = prevScrollTop;
                }
            },
            () => {
                state.loading = false;
            }
        );
    }

    public buscar(): void {
        this.resetFiltros();

        if (!this.puedeBuscar) {
            this.cancelarBusqueda();
            this.medicamentos = [];
            this.selectedItem = null;
            this.atributos = [];
            this.searched = false;
            this.hasBaseResults = false;
            this.loading = false;
            this.loadingMore = false;
            this.skip = 0;
            this.finScroll = false;
            return;
        }

        this.ejecutarBusqueda(false);
    }

    public aplicarFiltros(): void {
        if (!this.puedeBuscar) {
            return;
        }
        this.ejecutarBusqueda(false);
    }

    public cargarMas(): void {
        if (!this.puedeBuscar || this.loading || this.loadingMore || this.finScroll) {
            return;
        }
        this.ejecutarBusqueda(true);
    }

    public limpiarFiltros(): void {
        this.resetFiltros();
        if (this.puedeBuscar) {
            this.ejecutarBusqueda(false);
        }
    }

    private ejecutarBusqueda(concatenar: boolean): void {
        if (!concatenar) {
            this.cancelarBusqueda();
            this.skip = 0;
            this.finScroll = false;
            this.loading = true;
            this.loadingMore = false;
            this.searched = true;
            this.selectedItem = null;
            this.atributos = [];
        } else {
            this.loadingMore = true;
        }

        const params = this.buildSearchParams();
        const hayFiltros = this.hayFiltrosActivos;

        this.searchSubscription = this.vademecumService.searchMedications(params).subscribe(
            (data: IVademecumEntry[]) => {
                const items = data || [];
                if (concatenar) {
                    this.medicamentos = this.medicamentos.concat(items);
                    this.loadingMore = false;
                } else {
                    this.medicamentos = items;
                    if (!hayFiltros) {
                        this.hasBaseResults = items.length > 0;
                    }
                    this.loading = false;
                }
                this.skip += items.length;
                this.finScroll = items.length < this.limit;
            },
            () => {
                if (concatenar) {
                    this.loadingMore = false;
                } else {
                    this.medicamentos = [];
                    if (!hayFiltros) {
                        this.hasBaseResults = false;
                    }
                    this.loading = false;
                }
                this.plex.toast('danger', 'Error al consultar el vademécum');
            }
        );
    }

    private buildSearchParams(): IVademecumSearchParams {
        const params: IVademecumSearchParams = {
            limit: this.limit,
            skip: this.skip
        };
        if (this.searchTerm && this.searchTerm.trim()) {
            params.q = this.searchTerm.trim();
        }
        if (this.selectedAction) {
            const actionId = typeof this.selectedAction === 'object' ? this.selectedAction.id : this.selectedAction;
            if (actionId !== undefined && actionId !== null && String(actionId).trim()) {
                params.action = String(actionId).trim();
            }
        }
        if (this.selectedDrug) {
            const drugId = typeof this.selectedDrug === 'object' ? this.selectedDrug.id : this.selectedDrug;
            if (drugId !== undefined && drugId !== null && String(drugId).trim()) {
                params.drug = String(drugId).trim();
            }
        }
        if (this.filtros.atc && this.filtros.atc.trim()) {
            params.atc = this.filtros.atc.trim();
        }
        if (this.filtros.gtin && this.filtros.gtin.trim()) {
            params.gtin = this.filtros.gtin.trim();
        }
        if (this.filtros.snomed && this.filtros.snomed.trim()) {
            params.snomed = this.filtros.snomed.trim();
        }
        if (this.filtros.monodrogas && this.filtros.monodrogas.trim()) {
            params.monodroga = this.filtros.monodrogas.trim();
        }
        return params;
    }

    private createEmptyFiltros(): { atc: string; gtin: string; snomed: string; monodrogas: string } {
        return {
            atc: '',
            gtin: '',
            snomed: '',
            monodrogas: ''
        };
    }

    private resetFiltros(): void {
        this.filtros = this.createEmptyFiltros();
    }

    private cancelarBusqueda(): void {
        if (this.searchSubscription) {
            this.searchSubscription.unsubscribe();
            this.searchSubscription = null;
        }
    }

    public seleccionar(item: IVademecumEntry): void {
        this.selectedItem = item;
        this.atributos = this.buildAtributos(item);
    }

    public cerrar(): void {
        this.selectedItem = null;
        this.atributos = [];
    }

    public volver(): void {
        this.router.navigate(['/home']);
    }

    private buildAtributos(item: IVademecumEntry): Array<{ label: string; key: string; value: string }> {
        const booleanFormat = (val: any) => val === 'S' ? 'Sí' : (val === 'N' ? 'No' : (val ? String(val) : '—'));
        const arrayFormat = (val: any) => Array.isArray(val) && val.length ? val.join(', ') : '—';
        const jsonFormat = (val: any) => {
            if (!val) { return '—'; }
            if (Array.isArray(val) && !val.length) { return '—'; }
            if (typeof val === 'object' && !Object.keys(val).length) { return '—'; }
            return typeof val === 'object' ? JSON.stringify(val, null, 2) : String(val);
        };

        const mapDefinitions: Array<{ key: string; label: string; format?: (v: any) => string }> = [
            { key: 'id', label: 'ID (Alfabeta)' },
            { key: 'nombre', label: 'Nombre Comercial' },
            { key: 'presentacion', label: 'Presentación' },
            { key: 'estado', label: 'Estado', format: (v) => v === 'A' || v === 'V' ? 'Activo / Vigente' : (v === 'I' ? 'Inactivo' : (v || '—')) },
            { key: 'droga_descrip', label: 'Droga (Genérico)', format: (v) => v ? (item.droga ? `${v} (ID: ${item.droga})` : v) : (item.droga ? String(item.droga) : '—') },
            { key: 'accion_descrip', label: 'Acción Terapéutica', format: (v) => v ? (item.accion ? `${v} (ID: ${item.accion})` : v) : (item.accion ? String(item.accion) : '—') },
            { key: 'precio', label: 'Precio', format: (v) => (v !== undefined && v !== null && v !== 0) ? `$${v}` : (v === 0 ? '$0' : '—') },
            { key: 'vigencia', label: 'Vigencia de Precio' },
            { key: 'potencia', label: 'Potencia' },
            { key: 'unidadPotencia', label: 'Unidad de Potencia' },
            { key: 'unidades', label: 'Cantidad de Unidades' },
            { key: 'unidadUnidades', label: 'Unidad de las Unidades' },
            { key: 'forma', label: 'Forma Farmacéutica (ID)' },
            { key: 'via', label: 'Vía de Administración (ID)' },
            { key: 'laboratorio', label: 'Laboratorio (ID)' },
            { key: 'troquel', label: 'Número de Troquel' },
            { key: 'codigoDeBarras', label: 'Códigos de Barra', format: arrayFormat },
            { key: 'gtins', label: 'GTINs', format: arrayFormat },
            { key: 'atcs', label: 'Códigos ATC', format: arrayFormat },
            { key: 'heladera', label: 'Requiere Heladera', format: booleanFormat },
            { key: 'celiacos', label: 'Apto Celíacos', format: booleanFormat },
            { key: 'importado', label: 'Medicamento Importado', format: booleanFormat },
            { key: 'iva', label: 'IVA', format: (v) => v ? `${v}%` : '—' },
            { key: 'gravamen', label: 'Gravamen' },
            { key: 'tipoDeVenta', label: 'Tipo de Venta (ID)' },
            { key: 'controlSaludPublica', label: 'Control Salud Pública' },
            { key: 'tamanio', label: 'Tamaño' },
            { key: 'snomed', label: 'Código SNOMED' },
            { key: 'prospecto', label: 'ID Prospecto' },
            { key: 'fecha_act', label: 'Fecha de Actualización' },
            { key: 'ndrogas', label: 'Monodrogas (ndrogas)', format: jsonFormat },
            { key: 'cobs', label: 'Coberturas (cobs)', format: jsonFormat }
        ];

        const processedKeys = new Set<string>();
        const list: Array<{ label: string; key: string; value: string }> = [];

        for (const def of mapDefinitions) {
            processedKeys.add(def.key);
            const rawVal = item[def.key];
            const displayVal = def.format ? def.format(rawVal) : (rawVal !== undefined && rawVal !== null && rawVal !== '' ? String(rawVal) : '—');
            list.push({ label: def.label, key: def.key, value: displayVal });
        }

        for (const [k, v] of Object.entries(item)) {
            if (!processedKeys.has(k) && k !== 'droga' && k !== 'accion' && k !== 'search_text') {
                list.push({
                    label: k,
                    key: k,
                    value: jsonFormat(v)
                });
            }
        }

        return list;
    }
}

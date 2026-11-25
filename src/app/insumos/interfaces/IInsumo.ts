export interface IInsumo {
    unidadMedida?: 'ml' | 'grs' | 'cápsulas';
    id?: string;
    nombre: string;
    codigo: {
        fuente: 'SIFAHO' | 'SNOMED';
        valor: string;
    }[];
    tipo: 'dispositivo' | 'nutricion' | 'magistral';
    estado: 'activo' | 'inactivo';
    requiereEspecificacion: boolean;
    observaciones?: string;
}

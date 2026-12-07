export interface Line {
    id: string;
    name: string;
    publicCode: string;
}

export interface LinesResponse {
    updated_at: string;
    lines: Line[];
}
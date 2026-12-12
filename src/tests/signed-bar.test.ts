import { expect, it } from 'vitest';
import { signedBarSeries, splitSignedBar } from '../lib/normalize/numbers';

it('puts a positive value in the positive part, a negative one in the negative part, and neither for zero or a missing value', () => {
    expect(splitSignedBar(5)).toEqual({ pos: 5, neg: null });
    expect(splitSignedBar(-5)).toEqual({ pos: null, neg: -5 });
    expect(splitSignedBar(0)).toEqual({ pos: null, neg: null });
    expect(splitSignedBar(null)).toEqual({ pos: null, neg: null });
});

it('names the positive and negative series of a bar after its prefix', () => {
    expect(signedBarSeries('Licitaciones', 7)).toEqual({ Licitaciones_POS: 7, Licitaciones_NEG: null });
    expect(signedBarSeries('OtrosBCRA', -2)).toEqual({ OtrosBCRA_POS: null, OtrosBCRA_NEG: -2 });
    expect(signedBarSeries('EfectoTesoro', null)).toEqual({ EfectoTesoro_POS: null, EfectoTesoro_NEG: null });
});

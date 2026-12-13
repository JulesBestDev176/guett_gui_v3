import { addMoney, formatMoney, money, multiplyMoney, roundMoney } from './money';

const XOF = { code: 'XOF', minorUnits: 0, displaySymbol: 'FCFA' };
const EUR = { code: 'EUR', minorUnits: 2, displaySymbol: '€' };

describe('money', () => {
  it('R-T-6 refuse un montant non entier', () => {
    expect(() => money(12.5, 'XOF')).toThrow();
  });
  it('R-T-6 refuse d’additionner deux devises', () => {
    expect(() => addMoney(money(1, 'XOF'), money(1, 'EUR'))).toThrow();
  });
  it('R-T-6 arrondi bancaire', () => {
    expect(roundMoney(2.5)).toBe(2);
    expect(roundMoney(3.5)).toBe(4);
    expect(multiplyMoney(money(2000, 'XOF'), 1.5).amountMinor).toBe(3000);
  });
  it('R-T-12 formate FCFA sans décimales et euros avec centimes', () => {
    expect(formatMoney(money(12500, 'XOF'), 'fr-SN', XOF).replace(/\s/g, ' ')).toBe('12 500 FCFA');
    expect(formatMoney(money(1250000, 'EUR'), 'fr-FR', EUR).replace(/\s/g, ' ')).toBe('12 500,00 €');
  });
});

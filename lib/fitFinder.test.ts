import { describe, it, expect } from 'vitest'
import { recommendSize, estimateBody, garmentKind, addableSize, bodyStepValid, measurementsValid, hasMeasurements, type FitInput } from './fitFinder'

const base: FitInput = {
  gender: 'men', heightCm: 180, weightKg: 78, build: 'balanced',
  shouldersCm: 44, chestCm: 100, waistCm: 85, hipsCm: 100, legCm: 82,
}

const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const bodyOnly: FitInput = { gender: 'men', heightCm: 180, weightKg: 78, build: 'balanced' }

describe('recommendSize', () => {
  it('gives M for a man whose measurements sit in the middle of the M row', () => {
    expect(recommendSize(base).size).toBe('M')
  })

  it('gives XS for a small woman', () => {
    const r = recommendSize({ gender: 'women', heightCm: 160, weightKg: 50, build: 'slim', shouldersCm: 36, chestCm: 80, waistCm: 62, hipsCm: 86, legCm: 76 })
    expect(r.size).toBe('XS')
  })

  it('gives XXL for a large man', () => {
    const r = recommendSize({ ...base, heightCm: 192, weightKg: 118, build: 'broad', shouldersCm: 50, chestCm: 124, waistCm: 110, hipsCm: 118 })
    expect(r.size).toBe('XXL')
  })

  it('the same body is a bigger size for a woman than a man (different charts)', () => {
    const man = recommendSize({ ...base, shouldersCm: 40, chestCm: 92, waistCm: 78, hipsCm: 95 })
    const woman = recommendSize({ ...base, gender: 'women', shouldersCm: 40, chestCm: 92, waistCm: 78, hipsCm: 95 })
    expect(['XS', 'S', 'M', 'L', 'XL', 'XXL'].indexOf(woman.size)).toBeGreaterThan(['XS', 'S', 'M', 'L', 'XL', 'XXL'].indexOf(man.size))
  })

  it('suggests the next size up when the body falls between two sizes', () => {
    // man: chest 100 / waist 85.5 / hips 100.5 / shoulders 45 sit on the M/L border
    const r = recommendSize({ ...base, chestCm: 103.5, waistCm: 89.5, hipsCm: 103.5, shouldersCm: 45, heightCm: 180, weightKg: 82 })
    expect(r.between).toBeDefined()
  })

  it('a broader build never gives a smaller size than a slim build (measurements skipped)', () => {
    const slim = recommendSize({ ...bodyOnly, build: 'slim' })
    const broad = recommendSize({ ...bodyOnly, build: 'broad' })
    expect(order.indexOf(broad.size)).toBeGreaterThanOrEqual(order.indexOf(slim.size))
  })

  it('works without any measurements, from height, weight and build', () => {
    expect(recommendSize(bodyOnly).size).toBe('M')
    expect(recommendSize({ ...bodyOnly, heightCm: 168, weightKg: 52, build: 'slim' }).size).toBe('XS')
    expect(recommendSize({ ...bodyOnly, heightCm: 185, weightKg: 125, build: 'broad' }).size).toBe('XXL')
  })

  it('compares measurements directly with the chart: weight and build no longer matter', () => {
    const m = { shouldersCm: 44, chestCm: 100, waistCm: 85, hipsCm: 100 }
    expect(recommendSize({ ...bodyOnly, ...m, weightKg: 50, build: 'slim' }).size).toBe('M')
    expect(recommendSize({ ...bodyOnly, ...m, weightKg: 120, build: 'broad' }).size).toBe('M')
  })

  it('uses just the measurements that were entered', () => {
    // chest 116 is XL on the men's chart; nothing else entered
    expect(recommendSize({ ...bodyOnly, chestCm: 116 }).size).toBe('XL')
  })

  it('gives no length note without a leg measurement', () => {
    expect(recommendSize(bodyOnly).length).toBeUndefined()
  })

  it('short legs are flagged for a shorter cut, long legs for a longer one', () => {
    expect(recommendSize({ ...base, legCm: 70 }).length).toBe('short')
    expect(recommendSize({ ...base, legCm: 82 }).length).toBe('regular')
    expect(recommendSize({ ...base, legCm: 92 }).length).toBe('long')
  })
})

describe('bodyStepValid', () => {
  it('accepts a normal height and weight', () => {
    expect(bodyStepValid('180', '78')).toBe(true)
  })
  it('rejects empty, non-numeric and absurd values', () => {
    expect(bodyStepValid('', '78')).toBe(false)
    expect(bodyStepValid('abc', '78')).toBe(false)
    expect(bodyStepValid('100', '78')).toBe(false)
    expect(bodyStepValid('180', '20')).toBe(false)
  })
})

describe('measurementsValid', () => {
  const ok = { shoulders: '44', chest: '100', waist: '85', hips: '100', leg: '82' }
  it('accepts plausible measurements, with a decimal comma', () => {
    expect(measurementsValid({ ...ok, chest: '100,5' })).toBe(true)
  })
  it('accepts skipped (empty) measurements', () => {
    expect(measurementsValid({ shoulders: '', chest: '', waist: '', hips: '', leg: '' })).toBe(true)
    expect(measurementsValid({ ...ok, waist: '' })).toBe(true)
  })
  it('rejects an implausible measurement', () => {
    expect(measurementsValid({ ...ok, chest: '10' })).toBe(false)
    expect(measurementsValid({ ...ok, waist: 'abc' })).toBe(false)
  })
})

describe('hasMeasurements', () => {
  it('is false when everything was skipped, true when any field has a value', () => {
    expect(hasMeasurements({ shoulders: '', chest: '', waist: '', hips: '', leg: '' })).toBe(false)
    expect(hasMeasurements({ shoulders: '', chest: ' ', waist: '85', hips: '', leg: '' })).toBe(true)
  })
})

describe('estimateBody (height, weight, gender, build → body measurements)', () => {
  it('taller at the same BMI means bigger measurements and a bigger size', () => {
    // BMI 22 for both
    const small = recommendSize({ gender: 'men', heightCm: 160, weightKg: 56.3, build: 'balanced' })
    const tall = recommendSize({ gender: 'men', heightCm: 195, weightKg: 83.7, build: 'balanced' })
    expect(order.indexOf(tall.size)).toBeGreaterThan(order.indexOf(small.size))
  })

  it('heavier at the same height means a bigger size', () => {
    const light = recommendSize({ gender: 'men', heightCm: 180, weightKg: 68, build: 'balanced' })
    const heavy = recommendSize({ gender: 'men', heightCm: 180, weightKg: 98, build: 'balanced' })
    expect(order.indexOf(heavy.size)).toBeGreaterThan(order.indexOf(light.size))
  })

  it('an average German man (180 cm, 85 kg) gets L, an average German woman (166 cm, 68 kg) M or L', () => {
    expect(recommendSize({ gender: 'men', heightCm: 180, weightKg: 85, build: 'balanced' }).size).toBe('L')
    expect(['M', 'L']).toContain(recommendSize({ gender: 'women', heightCm: 166, weightKg: 68, build: 'balanced' }).size)
  })

  it('athletic gives bigger chest and shoulders but a smaller waist than balanced', () => {
    const bal = estimateBody('men', 180, 80, 'balanced')
    const ath = estimateBody('men', 180, 80, 'athletic')
    expect(ath.chestCm).toBeGreaterThan(bal.chestCm)
    expect(ath.shouldersCm).toBeGreaterThan(bal.shouldersCm)
    expect(ath.waistCm).toBeLessThan(bal.waistCm)
  })

  it('says whether the size was estimated or measured', () => {
    expect(recommendSize(bodyOnly).estimated).toBe(true)
    expect(recommendSize({ ...bodyOnly, chestCm: 100 }).estimated).toBe(false)
  })
})

describe('product gender picks the chart', () => {
  const woman: FitInput = { gender: 'women', heightCm: 168, weightKg: 62, build: 'balanced' }

  it('a unisex product uses the men’s chart, so a woman comes out smaller than on a women’s product', () => {
    const uni = recommendSize({ ...woman, productGender: 'UNISEX' })
    const wom = recommendSize({ ...woman, productGender: 'WOMEN' })
    expect(uni.chart).toBe('men')
    expect(wom.chart).toBe('women')
    expect(order.indexOf(uni.size)).toBeLessThan(order.indexOf(wom.size))
  })

  it('a men’s product uses the men’s chart for anyone; a women’s product the women’s chart', () => {
    expect(recommendSize({ ...woman, productGender: 'MEN' }).chart).toBe('men')
    expect(recommendSize({ ...bodyOnly, productGender: 'WOMEN' }).chart).toBe('women')
  })

  it('without a product gender the chart follows the body', () => {
    expect(recommendSize(woman).chart).toBe('women')
    expect(recommendSize({ ...woman, productGender: null }).chart).toBe('women')
  })
})

describe('garment kind', () => {
  it('reads trousers and skirts from the name or category, everything else is a top', () => {
    expect(garmentKind('Streetwear', 'Enunas Cargo Pant')).toBe('bottom')
    expect(garmentKind('denim', 'Slim Jeans')).toBe('bottom')
    expect(garmentKind('hosen', 'Wide Leg')).toBe('bottom')
    expect(garmentKind('Streetwear', 'Faltenrock')).toBe('bottom')
    expect(garmentKind('jacken', 'Enunas Aurora Parka')).toBe('top')
  })

  it('a jacket stays a top even with a trouser word in its name', () => {
    expect(garmentKind('denim', 'Jeansjacke')).toBe('top')
    expect(garmentKind('Streetwear', 'Cargo Jacket')).toBe('top')
  })

  it('for trousers waist and hips decide, not the chest', () => {
    const m = { ...bodyOnly, chestCm: 124, shouldersCm: 50, waistCm: 85, hipsCm: 100 }
    expect(recommendSize({ ...m, kind: 'bottom' }).size).toBe('M')
  })

  it('for tops the hips do not count', () => {
    const m = { ...bodyOnly, chestCm: 100, shouldersCm: 44, waistCm: 85, hipsCm: 121 }
    expect(recommendSize({ ...m, kind: 'top' }).size).toBe('M')
  })

  it('the largest relevant measurement pulls the size up: a top must fit the chest', () => {
    // chest L, shoulders L, waist M
    const m = { ...bodyOnly, chestCm: 107.5, shouldersCm: 46, waistCm: 85.5 }
    expect(recommendSize({ ...m, kind: 'top' }).size).toBe('L')
  })
})

describe('addableSize (Größentabelle row → cart)', () => {
  const offered = [
    { size: 'S', unavailable: false },
    { size: 'm', unavailable: false },
    { size: 'L', unavailable: true },
  ]
  it('gives the product’s own size label for a row it sells, ignoring case', () => {
    expect(addableSize('S', offered)).toBe('S')
    expect(addableSize('M', offered)).toBe('m')
  })
  it('gives nothing for a sold-out size or one the product does not come in', () => {
    expect(addableSize('L', offered)).toBeUndefined()
    expect(addableSize('XL', offered)).toBeUndefined()
  })
  it('matches a brand chart’s own labels, whatever their case', () => {
    const own = [{ size: 'One Size', unavailable: false }, { size: '36', unavailable: false }]
    expect(addableSize('one size', own)).toBe('One Size')
    expect(addableSize('36', own)).toBe('36')
  })
})

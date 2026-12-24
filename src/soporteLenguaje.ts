// Filtro de groserías del chat: tapa la palabra en pantalla y avisa para que Max pida respeto.
// Compara palabras completas, así «computadora», «disputa» o «Cono Norte» no se confunden con un insulto.

const SIGNOS: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
}
/** «PUUT0» → «puto»: minúsculas, sin tildes, sin números disfrazados ni letras repetidas. */
const limpiar = (palabra: string) =>
  palabra
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[013457@$!]/g, (c) => SIGNOS[c])
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1')

const GROSERIA = new RegExp(
  '^(?:' +
    [
      // Generales
      'p[uv]t[oa]s?|putit[oa]s?|putaz?[oa]|puter[oa]|putamadre|put[ao]s?madre|hijueput\\w*|jueput\\w*|hijodeput\\w*|reput[oa]',
      'mierd\\w*|mierder[oa]|mrda?|caraj[oa]s?|carajad\\w*|cojon\\w*',
      'cabron(?:es|a|as)?|cabro|maric(?:a|as|on|ones|ona|onada)|mamon(?:es|a)?|malparid[oa]s?|gonorea|pirobo',
      'culos?|culer[oa]s?|cul[ie]ad[oa]s?|cag(?:ar|ada|adas|ado|on|ona|ones|aste|o|ue|ando|ate)',
      'jod(?:er|e|es|a|an|as|ido|ida|idos|iste|ete|anse|iendo)|folar',
      'imbecil(?:es)?|idiot(?:a|as|ez)|estupid(?:o|a|os|as|ez|eces)|tarad(?:o|a|os|as)|babos(?:o|a|os|as)|subnormal(?:es)?|mongol(?:o|ic[oa])',
      // Más usadas en el Perú
      'conch[ae](?:de)?(?:tu|su)(?:madre|mare|mare?s?|mr)|re?conchatum\\w*|conchud[oa]s?|conchasum\\w*',
      'r?ctmr?e?|r?csmr?e?|ptmr?e?|hdp|hdptm|ctmare|vrga?|vergas?|vergon|alaverga',
      '(?:hu|w|gu|v)e[vb]on(?:a|es|as|azo)?|weon(?:es|a)?|(?:hu|w|gu)e[vb]ad(?:a|as|ita)|(?:hu|w)e[vb]ear',
      'cojud(?:o|a|os|as|ez|eces|azo)|pendej(?:o|a|os|as|ada|adas|ito)|chuch(?:a|amadre|asumadre|atumadre)|rechucha',
      'pingas?|pichulas?|pich[iu]lon|chupapinga|chupala|mamahue?[vb]\\w*|mamaverga|mamaguev\\w*|rosquetes?|cachero',
      // En inglés
      'fuck\\w*|motherfuck\\w*|shit|bulshit|bitch(?:es)?|ashole',
    ].join('|') +
    ')$',
)
// Se dicen en varias palabras, o solo ofenden si van dirigidas a alguien
const FRASES = [
  /\bconch[ae]\s+(?:de\s+)?(?:tu|su)\s+(?:madre|mare|mother)\b/gi,
  /\b(?<=eres\s+(?:un|una)\s+)(?:perra|zorra|rata|animal|cerdo|cerda)\b/gi,
  /\bco[ñÑ](?:o|azo)\b/gi,
]
const taparla = (palabra: string) => palabra[0] + '*'.repeat(Math.max(palabra.length - 1, 2))

/** Devuelve el texto con las groserías tapadas y si encontró alguna. */
export function cuidar(texto: string): { texto: string; grosero: boolean } {
  let grosero = false
  const tapar = (palabra: string) => {
    grosero = true
    return taparla(palabra)
  }
  let limpio = texto
  for (const frase of FRASES) limpio = limpio.replace(frase, tapar)
  // Letras separadas para esquivar el filtro: «p u t o», «m.i.e.r.d.a»
  limpio = limpio.replace(/(?<![\p{L}\d])(?:[\p{L}\d][\s.\-_*]+){2,}[\p{L}\d](?![\p{L}\d])/gu, (t) =>
    GROSERIA.test(limpiar(t)) ? tapar(t.replace(/[\s.\-_*]/g, '')) : t,
  )
  limpio = limpio.replace(/[\p{L}\d@$]+(?:[!*][\p{L}\d@$]+)*/gu, (t) =>
    GROSERIA.test(limpiar(t)) ? tapar(t) : t,
  )
  return { texto: limpio, grosero }
}

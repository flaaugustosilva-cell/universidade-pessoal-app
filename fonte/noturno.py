"""Modo escuro do App: troca as cores escritas no CSS por variáveis com um valor claro e um escuro.

O CSS do app foi escrito com cores fixas (centenas de regras). Em vez de repetir cada regra para o modo escuro, o
build passa o CSS por aqui: cada cor vira var(--x, cor original) e, no fim, um bloco ":root.dark" diz o valor escuro.
No modo claro nada muda. O papel da cor (fundo, texto ou linha) decide a conversão, porque o mesmo branco é cartão
num lugar e texto sobre botão em outro.
"""
import math
import re

FUNDO, TEXTO, LINHA = 'f', 't', 'l'
# O quadro de escrita e os mapas do Caderno trazem desenhos com tinta escura própria: continuam claros.
CLAROS = ('.ec-quadro', '.es-mapa-svg svg', '.up-hero')
PROP = re.compile(r'(?P<ini>^|[;\s])(?P<p>background(?:-color|-image)?|color|fill|stroke|accent-color|caret-color|(?:border|outline)[a-z-]*|'
                  r'box-shadow|--tw-gradient-(?:from|to|stops)|--tw-ring-color)\s*:\s*(?P<v>[^;]+)')
COR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)\s*([^)]*(?:\([^)]*\))?[^)]*)\)|\bwhite\b')


def _para_oklch(r, g, b):
    r, g, b = [(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (r / 255, g / 255, b / 255)]
    l, m, s = (max(x, 0) ** (1 / 3) for x in (.4122214708 * r + .5363325363 * g + .0514459929 * b,
               .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b))
    L = .2104542553 * l + .793617785 * m - .0040720468 * s
    a, bb = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s
    return L, math.hypot(a, bb), math.atan2(bb, a)


def _para_rgb(L, C, h):
    while True:
        a, bb = C * math.cos(h), C * math.sin(h)
        l, m, s = ((L + .3963377774 * a + .2158037573 * bb) ** 3, (L - .1055613458 * a - .0638541728 * bb) ** 3,
                   (L - .0894841775 * a - 1.291485548 * bb) ** 3)
        rgb = (4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
               -.0041960863 * l - .7034186147 * m + 1.707614701 * s)
        if all(-.002 <= x <= 1.002 for x in rgb) or C < .002:
            break
        C *= .92  # cor fora do que a tela mostra: reduz a saturação
    return tuple(round(255 * min(1, max(0, 12.92 * x if x <= .0031308 else 1.055 * max(x, 0) ** (1 / 2.4) - .055))) for x in rgb)


def escura(rgb, papel):
    """Cor do modo escuro para uma cor do modo claro, ou a mesma cor quando ela já serve."""
    L, C, h = _para_oklch(*rgb)
    neutra = C < .035
    if papel == FUNDO:
        if L < .8:
            return rgb  # botões e faixas coloridas já têm texto claro
        if neutra:
            return (26, 32, 56) if L > .99 else (36, 43, 72) if L > .93 else (52, 61, 92)
        return _para_rgb(.33, min(C * 1.2 + .03, .08), h)
    if papel == LINHA:
        if L < .8:
            return rgb if L > .5 else _para_rgb(.7, C, h)
        return (58, 68, 99) if neutra else _para_rgb(.5, min(C + .03, .1), h)
    if L >= .82:
        return rgb  # texto claro sobre fundo colorido
    if neutra or C < .05:
        return (243, 245, 252) if L < .36 else (185, 193, 217)
    return _para_rgb(.84, min(C, .11), h)


def aplicar(css):
    """Devolve (css com variáveis, bloco :root.dark)."""
    usadas = {}

    def trocar(papel):
        def f(m):
            t = m.group(0)
            if t.startswith('rgb'):
                rgb, resto = tuple(int(m.group(i)) for i in (1, 2, 3)), m.group(4).strip()
            else:
                h = 'ffffff' if t == 'white' else t[1:]
                h = ''.join(c * 2 for c in h) if len(h) in (3, 4) else h
                if len(h) not in (6, 8):
                    return t
                rgb, resto = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), (f'/ {int(h[6:], 16) / 255:.3f}' if len(h) == 8 else '')
            nova = escura(rgb, papel)
            if nova == rgb:
                return t
            nome = f'--{papel}{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}'
            usadas[nome] = nova
            if resto and resto[0] in ',':
                resto = '/ ' + resto[1:].strip()
            return f'rgb(var({nome},{rgb[0]} {rgb[1]} {rgb[2]}){" " + resto if resto else ""})'
        return f

    def regra(m):
        seletor, corpo = m.group(1), m.group(2)
        if any(c in seletor for c in CLAROS) or '.dark' in seletor:
            return m.group(0)

        def decl(d):
            p = d.group('p')
            papel = TEXTO if p in ('color', 'fill', 'caret-color') else \
                FUNDO if p.startswith(('background', '--tw-gradient')) else LINHA
            # Sombra escura continua escura; só as sombras claras (bordas "3D" dos botões) mudam.
            return d.group('ini') + p + ':' + COR.sub(trocar(papel), d.group('v')) if 'url(' not in d.group('v') else d.group(0)
        if 'box-shadow' in corpo:
            partes = re.split(r'(box-shadow\s*:[^;]+)', corpo)
            corpo = ''.join(x if x.startswith('box-shadow') and not re.search(r'#(?:cbd5e1|e2e8f0)', x) else PROP.sub(decl, x) for x in partes)
        else:
            corpo = PROP.sub(decl, corpo)
        return seletor + '{' + corpo + '}'

    css = re.sub(r'([^{}]+)\{([^{}]*)\}', regra, css)
    return css, ':root.dark{' + ';'.join(f'{n}:{r} {g} {b}' for n, (r, g, b) in sorted(usadas.items())) + '}\n'

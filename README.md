![LAP — Cronômetro com voltas](.github/banner.png)

# LAP — Cronômetro com voltas

[![Testes](https://github.com/CodeWhispering/stopwatch-laps/actions/workflows/testes.yml/badge.svg)](https://github.com/CodeWhispering/stopwatch-laps/actions/workflows/testes.yml)

Cronômetro preciso com registro de voltas, destaque da melhor e da pior volta, comparação com a média e exportação CSV. O tempo **continua contando mesmo se você recarregar ou fechar a aba**.

![Cronômetro — desktop](screenshots/desktop.png)

## O problema

Cronômetros feitos com `setInterval` somando "+10 ms" a cada tique **atrasam**: o navegador reduz a frequência dos timers em abas em segundo plano, e qualquer travamento faz o cronômetro perder tempo. Também é comum perder tudo ao recarregar a página. Este projeto resolve as duas coisas com um modelo diferente: o tempo nunca é somado; é sempre **calculado** a partir do instante de início.

## Funcionalidades

- Iniciar, pausar, retomar e zerar, com precisão de centésimos
- Registro de até 999 voltas: tempo da volta, total acumulado e **diferença em relação à média**
- **Melhor volta em verde e pior em vermelho**, com barras proporcionais para comparar visualmente
- Estatísticas: melhor, pior, média e quantidade de voltas
- **Persistência**: recarregar ou fechar a aba não para o cronômetro
- Sincronização entre abas abertas no mesmo navegador
- Tempo em andamento no título da aba
- Atalhos: **Espaço** inicia/pausa, **V** registra volta, **Z** zera
- **Exportação CSV** compatível com Excel em português (`;` e BOM UTF-8)
- Proteção contra volta de 0 ms (clique duplo)
- Responsivo e com respeito a `prefers-reduced-motion`

## Tecnologias

- **JavaScript (ES Modules)**, sem framework
- **Vite** e **Vitest**
- `performance.now()`, `requestAnimationFrame`, Storage API (com evento `storage`)
- HTML5 e CSS3

## Como a precisão é garantida

O estado guarda apenas três informações: **status**, **tempo acumulado** até a última pausa e **instante de início** da corrida atual. O tempo exibido é sempre:

```
decorrido = acumulado + (agora − início)
```

O relógio usado é `performance.timeOrigin + performance.now()`:

- **monotônico**: não pula se o relógio do sistema for ajustado;
- **em milissegundos de época**: o instante de início continua válido depois de recarregar a página.

O `requestAnimationFrame` serve só para **desenhar** a tela; ele não participa da contagem. Se a aba ficar em segundo plano por 10 minutos, ao voltar o cronômetro mostra exatamente os 10 minutos.

O display **trunca** os centésimos em vez de arredondar: um cronômetro nunca deve mostrar um tempo que ainda não passou.

## Estrutura

```
stopwatch-laps/
├── index.html
├── public/favicon.svg
├── src/
│   ├── stopwatch.js   # Máquina de estados, voltas, estatísticas, formatação, CSV e restauração (puro)
│   ├── main.js        # Interface, laço de desenho, atalhos e persistência
│   └── style.css
├── tests/
└── screenshots/
```

## Instalação

> **No Windows:** dois cliques em `iniciar.bat` instalam as dependências (só na primeira vez) e abrem o projeto.

Requisitos: **Node.js 20+** e npm.

```bash
git clone https://github.com/CodeWhispering/stopwatch-laps.git
cd stopwatch-laps
npm install
```

## Execução

```bash
npm run dev       # http://localhost:5173
npm run build
npm run preview
```

## Testes

```bash
npm test
```

A lógica é testada com um **relógio falso**, sem esperas reais: pausar e retomar sem perder nem ganhar tempo, voltas e volta em andamento, relógio que "volta" (nunca gera tempo negativo), limite de voltas, estatísticas com empate, formatação (truncamento, virada de hora), CSV e restauração de estados válidos e corrompidos.

No navegador, o teste de interface usa o relógio controlado do Playwright para conferir tempos exatos de voltas, a pausa, a persistência após recarregar e a exportação do CSV.

## Exemplos de uso

| Ação | Resultado |
|---|---|
| `Espaço` → esperar 1,53 s → `V` | Volta 1 registrada com 00:01.53 |
| Mais voltas | Melhor em verde, pior em vermelho, diferença em relação à média em cada linha |
| Recarregar a página | Mesmo tempo e mesmas voltas, continuando a contar |
| `Exportar CSV` | `volta;tempo_volta;tempo_total;volta_ms;total_ms` |

## Capturas de tela

| Mobile (pausado) | Estado vazio |
|---|---|
| ![Mobile](screenshots/mobile.png) | ![Vazio](screenshots/empty-state.png) |

## Licença

MIT

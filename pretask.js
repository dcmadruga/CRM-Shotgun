// Pré TASK: tela de validação final de tudo o que foi lançado nos passos anteriores.
// Abre no Passo 4 da proposta (vendedor) e no card do TASK (equipe), sempre a mesma tela.
// Dados: propostas/{id}/etapa4/dados.pre (cabeçalho, base e filiais) + valores/campos (Parâmetros Pré TASK).
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v || '').replace(/\D/g, '');
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const nomePosto = (raz, tipo) => (raz = String(raz || '').trim()) ? (tipo === 'Loja' ? 'Loja - ' : 'Posto - ') + raz : ''; // sugestão do Nome do Posto (Posto simples), conforme o Tipo da unidade
  const fmtD = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
  const isoDe = v => { v = String(v || ''); let m = v.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = v.match(/^\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\s*$/); if (!m) return ''; const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
  // Responsável (nome e e-mail): cada um na sua linha, para caber no campo (1.12.11.006)
  const quemHtml = (n, e) => (n || e) ? `<span class="ptquem">${n ? `<span>${esc(n)}</span>` : ''}${e ? `<span class="ptmail" title="${esc(e)}">${esc(e)}</span>` : ''}</span>` : '';
  const fmtTs = ts => ts && ts.toDate ? ts.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const STATUS = { fut: 'FUTURO', and: 'EM ANDAMENTO', fin: 'FINALIZADO' };
  const copia = o => JSON.parse(JSON.stringify(o));
  // Onde ficam os anexos: na proposta (propostas/{id}) ou, no cadastro direto do TASK, no próprio card (tasks/{id})
  const raiz = x => Array.isArray(x) ? x : ['propostas', x];
  const raizC = () => C.direto ? ['tasks', C.tid] : ['propostas', C.pid];

  /* ---------- Estilos ---------- */
  const css = `
.ptdlg{width:min(1180px,calc(100vw - 24px))}
.ptdlg .tkdlghead{flex-wrap:wrap}
/* Maximizada (tela toda): o cabeçalho fica fixo e só o corpo rola, assim o menu lateral não passa por baixo do cabeçalho */
.ptdlg.cheia[open]{display:flex;flex-direction:column;overflow:hidden}
.ptdlg.cheia #ptBody{flex:1 1 auto;min-height:0;overflow:auto}
.ptdlg.cheia .dgmenu{top:0}
.pthead{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto}
.pthead .hint{max-width:420px}
#ptSalvar.incompleto,#ptSalvar.semaceite{opacity:.5;cursor:not-allowed;filter:grayscale(.4)}
#ptSalvar.semaceite .pttrv{width:14px;height:14px;vertical-align:-2px;margin-right:6px}
/* 1.12.14.006: contrato aguardando aceite: adianta os dados com o salvar parcial; o salvar final espera o aceite */
.ptaceite{display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;padding:10px 12px;border:1px solid var(--accent);border-radius:8px;background:color-mix(in srgb,var(--accent) 8%,transparent);font-size:13.5px;line-height:1.45}
.ptaceite svg{width:16px;height:16px;flex:none;margin-top:2px;color:var(--accent-text)}
.ptaceite b{color:var(--accent-text)}
/* Somente leitura (vendedor, depois do Pré TASK lançado): some o que grava ou muda arquivo */
.ptsoler #ptSalvar,.ptsoler #ptParcial,.ptsoler .ptpfoot,.ptsoler [data-anxrm],.ptsoler .ptanx label.bt,.ptsoler .ptanx .colarbt,.ptsoler [data-ptladd],.ptsoler [data-ptlrm],.ptsoler [data-ptcopia]{display:none!important}
.ptsoler #ptCorpo :is(input,select,textarea):disabled{opacity:1;color:var(--fg);-webkit-text-fill-color:var(--fg);cursor:default}
.ptleitura{display:flex;gap:8px;align-items:center;margin:0 0 12px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--field);font-size:13.5px}
.ptleitura svg{width:16px;height:16px;flex:none}
#ptBody{padding:16px}
.ptgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px 14px;align-items:start}
/* 1.12.10.006: pergunta do setor no topo do item */
.ptsetq{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;padding:14px 16px;margin:0 0 16px;border-radius:12px;border:1px solid var(--accent,#652C90);background:var(--accent-soft,rgba(101,44,144,.1))}
.ptsetq>.ptf{margin:0;flex:0 1 auto;min-width:0;max-width:100%}.ptsetq .ptsetqt>span{white-space:normal;overflow-wrap:anywhere}.ptsetq>.ptf>span:first-child,.ptsetq .ptsetqt>span{font-size:15px;font-weight:700;color:var(--fg)}
.ptsetq>p{flex:1 1 260px;margin:0;font-size:12.5px;color:var(--muted);line-height:1.4}.ptsetq>p b{color:var(--fg)}
.ptsec.ptvazio{display:none}
.ptsetqf{display:flex;flex-wrap:wrap;gap:8px 18px;flex-basis:100%;order:3}.ptsetqf .ptf{margin:0}
.ptgrid .full,.ptgrid>.ptfull{grid-column:1/-1}
.ptgrid .pttermo{grid-column:1/-1}
.pttermo{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--accent,#652C90) 35%,var(--line,#ddd));background:color-mix(in srgb,var(--accent,#652C90) 7%,transparent);border-radius:10px}
.pttermo.ok{border-color:color-mix(in srgb,#1f7a46 40%,var(--line,#ddd));background:color-mix(in srgb,#1f7a46 8%,transparent)}
/* 1.12.09.014: título sozinho na linha; texto à esquerda e status + botões à direita; "Vai para" à esquerda e "Enviar para outra pessoa" à direita */
.pttermo .tt{flex-basis:100%;display:block}.pttermo .stl{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:13px}.pttermo .stl .k{font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}.pttermo .stl small{color:var(--muted)}.pttermo .ac{display:flex;flex-wrap:wrap;gap:10px;margin-left:auto}.pttermo .ds{flex:1 1 220px;color:var(--muted)}
.pttermo .st{font-size:12px;font-weight:600;border-radius:999px;padding:3px 10px;background:color-mix(in srgb,#d69e2e 18%,transparent);color:#8a5a00}
.pttermo.ok .st{background:color-mix(in srgb,#1f7a46 16%,transparent);color:#1f7a46}
:root:not([data-theme="light"]) .pttermo .st{color:#f0c060}:root:not([data-theme="light"]) .pttermo.ok .st{color:#6fd39a}
.pttermo .zap{background:#1fa855;color:#fff;border-color:#1fa855}
.pttermo .para{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px}.pttermo .para small{color:var(--muted)}
.pttermo .outra{display:inline-flex;flex-direction:row;align-items:center;gap:6px;margin-left:auto;font-size:13px;font-weight:500;letter-spacing:0;color:var(--fg);cursor:pointer}.pttermo .outra input{width:auto;min-width:0;margin:0;padding:0;flex:none}
@media (max-width:600px){.pttermo .ac{flex-basis:100%}.pttermo .ac button{flex:1 1 auto}}
.pttermo .outraf{display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%}.pttermo .outraf input{flex:1;min-width:180px}
[data-pttc]{display:contents}
.pttcok,.pttcag{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:3px 10px;background:color-mix(in srgb,#1f7a46 16%,transparent);color:#1f7a46}.pttcag{background:color-mix(in srgb,#d69e2e 18%,transparent);color:#8a5a00}:root:not([data-theme="light"]) .pttcok{color:#6fd39a}:root:not([data-theme="light"]) .pttcag{color:#f0c060}
.pttermo .falta{flex-basis:100%;font-size:12.5px;color:var(--danger,#b42335)}
/* Status e datas: Status e Modalidade lado a lado; datas e responsáveis em linhas próprias, com as colunas do resto da tela */
.ptlin1{display:flex;flex-wrap:wrap;gap:12px 32px;align-items:start}
.ptlin{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px 14px;align-items:start}
.ptf{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:var(--muted);min-width:0}
.ptf>span b{color:var(--danger)}
.ptf input,.ptf select,.ptf textarea{font:inherit;font-weight:400;font-size:14px;color:var(--fg)}
.ptf .falta,.ptgrid .falta{border-color:#d69e2e!important;background:color-mix(in srgb,#d69e2e 12%,var(--field))}
.ptf .erro,.ptgrid .erro{border-color:var(--danger)!important;box-shadow:0 0 0 1px var(--danger);background:color-mix(in srgb,var(--danger) 7%,var(--field))}
.ptfaltamsg{display:block;color:var(--danger);font-size:12px;font-weight:600}
.ptalvo{animation:ptalvo 1.2s ease-out 2}@keyframes ptalvo{from{box-shadow:0 0 0 5px color-mix(in srgb,var(--danger) 45%,transparent)}to{box-shadow:0 0 0 1px var(--danger)}}
@media (prefers-reduced-motion:reduce){.ptalvo{animation:none}}
.ptdw{display:contents}
/* 1.12.45: Sim/Não que abre um grupo começa sempre numa linha nova; seção com colunas: 4 (ex.: PIX) mostra cada grupo numa linha */
.ptgrid .ptnova{grid-column-start:1}
@media (min-width:900px){.ptgrid[data-cols="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}}
.ptseg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--field);align-self:flex-start}
.ptseg button{border:0;border-radius:0;background:none;font:inherit;font-size:13px;font-weight:500;padding:7px 14px;color:var(--fg);cursor:pointer;min-height:0}
.ptseg button+button{border-left:1px solid var(--line)}
.ptseg button[aria-pressed=true]{background:var(--accent);color:var(--accent-fg);font-weight:600}
.ptseg button:disabled{opacity:.4;cursor:not-allowed}
.ptseg.st button[data-v=fut][aria-pressed=true]{background:#2b6cb0}.ptseg.st button[data-v=and][aria-pressed=true]{background:#b7791f}.ptseg.st button[data-v=fin][aria-pressed=true]{background:#2f8f57}
.ptseg.erro{border-color:var(--danger)}
.ptro{border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:var(--field);color:var(--fg);font-weight:400;font-size:14px;min-height:38px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ptro small{color:var(--muted)}
/* 1.12.11.006: nome e e-mail do responsável em linhas próprias; o e-mail quebra onde precisar para não estourar o campo */
.ptro{min-width:0;overflow-wrap:anywhere}
.ptquem{display:flex;flex-direction:column;gap:1px;flex-basis:100%;min-width:0}
.ptquem .ptmail{font-size:13px;color:var(--muted);overflow-wrap:anywhere}
.ptvcnpj{overflow-x:auto;border:1px solid var(--line);border-radius:8px}.ptvcnpj table{width:100%;border-collapse:collapse;font-size:13px;min-width:520px;font-weight:400;color:var(--fg)}.ptvcnpj th{text-align:left;font-weight:600;color:var(--muted);padding:7px 10px;border-bottom:1px solid var(--line)}.ptvcnpj td{padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}.ptvcnpj td small{display:block;color:var(--muted);font-size:12px}.ptvcnpj .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ptvcnpj tfoot td{font-weight:700;border-bottom:0;background:var(--accent-soft)}
.ptsec{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface)}
.ptsec>h5{margin:0;background:var(--ink-2);color:var(--ink-fg);border-left:3px solid var(--accent);font-family:var(--display);font-weight:500;font-size:13.5px;letter-spacing:.03em;padding:8px 14px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ptsec>h5 small{font-family:var(--body);font-weight:500;font-size:12px;opacity:.92}
.ptsec>.ptgrid,.ptsec>.ptin{padding:14px}
.ptpainel{display:flex;flex-direction:column;gap:14px}
.ptfin{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px;align-items:start}
.ptfin .ptsec>h5 .ptfq{font-family:var(--body);font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--accent-soft);color:var(--accent-text)}
.ptfin .ptsec.rev>h5{border-left-color:var(--ok-strong)}.ptfin .ptsec.rev>h5 .ptfq{background:var(--ok-soft);color:var(--ok-text)}
.ptfin ul{list-style:none;margin:0;padding:4px 14px}.ptfin li{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}.ptfin li:last-child{border-bottom:0}
.ptfin .d{min-width:0;font-size:14px;font-weight:600;color:var(--fg)}.ptfin .d small{display:block;font-weight:400;font-size:13px;color:var(--muted);margin-top:2px}.ptfin .d em{display:block;font-style:normal;font-weight:400;font-size:12px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}
.ptfin .v{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ptfin .v strong{display:block;font-size:15px;font-weight:700;color:var(--fg)}.ptfin .v small{display:block;font-size:12px;color:var(--muted)}
.ptfin li.ptfl{display:block}.ptfin li.ptfl>.cab{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.ptfin .its{margin:8px 0 0;border:1px solid var(--line);border-radius:8px;overflow:hidden}.ptfin .its>div{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:7px 10px;border-bottom:1px solid var(--line);font-size:13px;color:var(--fg)}.ptfin .its>div:last-child{border-bottom:0}
.ptfin .its .n{min-width:0;overflow-wrap:anywhere}.ptfin .its .n small{display:block;color:var(--muted);font-size:12px;margin-top:1px}.ptfin .its .q{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:600}.ptfin .its .q s{color:var(--muted);font-weight:400;font-size:12px;display:block}
.ptfin .tot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;padding:10px 14px;background:var(--accent-soft);font-size:13px;color:var(--fg)}.ptfin .tot b{font-weight:700;font-variant-numeric:tabular-nums}.ptfin .rev .tot{background:var(--ok-soft)}
.ptfil{width:100%;border-collapse:collapse;font-size:13px;min-width:760px}
.ptfil th{text-align:left;font-size:11.5px;color:var(--muted);font-weight:600;padding:6px;border-bottom:1px solid var(--line);white-space:nowrap}
.ptfil td{padding:5px 6px;border-bottom:1px solid var(--line);vertical-align:middle}
.ptfil input,.ptfil select{width:100%;font:inherit;font-size:13px}
.ptfil td.cod{width:70px}.ptfil td.tp{width:110px}.ptfil td.cn{width:170px}.ptfil td.f1{width:70px;text-align:center}.ptfil td.pdv{width:118px}
.ptfil th b{color:var(--danger)}.ptfil input[type=radio]{width:auto}.ptfil td.sg-faltou{outline-offset:0;box-shadow:none}
.ptfil:has(td.rg){min-width:1000px}.ptfil td.rg{min-width:190px}.ptfil td.rg .ptauto{display:block;margin:2px 0}.ptfil td.rg .ptregok{margin-top:4px;width:auto}
.ptfil tr.f100 td{background:color-mix(in srgb,var(--purple) 12%,transparent)}
.ptfil .tag100{display:inline-block;margin-left:4px;font-size:10.5px;font-weight:700;background:var(--accent);color:var(--accent-fg);border-radius:999px;padding:1px 6px}
.ptscroll{overflow-x:auto}
.ptnote{font-size:12.5px;color:var(--muted);font-weight:400;margin:0}
.ptanp .anpacao{margin-top:0}.ptanp .anpbusca{margin:10px 0 0}
.pttabs{display:flex;gap:6px;flex-wrap:wrap}
.ptemb{display:flex;flex-direction:column;gap:8px;scroll-margin-top:12px}
/* bloco embutido sem nenhum campo à mostra na filial aberta (ex.: Contato Cliente: Conciliação de Cartões com Não) some inteiro, com as abas */
.ptemb:not(:has(.ptsec:not([hidden]):not(.ptvazio):not(.ptfnao) > .ptgrid:not([hidden]) > :not([hidden]))){display:none}
.pttabs button{border-radius:999px;padding:6px 12px;font-size:13px}
.pttabs button[aria-selected=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.ptfnada{padding:12px 14px;border:1px dashed var(--line);border-radius:12px}.ptfnada.ptcheio{display:none}.ptsec.ptfnao{display:none}.pttabs[hidden],.pttabs [hidden]{display:none}.ptfnada b{color:var(--fg)}
.ptanx{display:flex;flex-direction:column;gap:6px}
.ptbsel{display:block;margin-top:6px}.ptlogoband{display:inline-flex;align-items:center;height:50px;padding:6px 12px;background:#fff;border:1px solid #d6d6de;border-radius:8px;box-sizing:border-box}.ptlogoband img{height:34px;max-width:180px;object-fit:contain}.ptbsel:empty{display:none}.ptselo{display:inline-flex;flex-direction:column;justify-content:center;min-width:120px;height:50px;padding:0 14px;border-radius:8px;font-weight:700;font-size:15px;letter-spacing:.04em;text-transform:uppercase;line-height:1.05;box-shadow:inset 0 -6px 0 var(--b2);white-space:nowrap}.ptselo small{font-size:9.5px;font-weight:500;letter-spacing:.08em;opacity:.85}
.ptanx .lista{display:flex;flex-wrap:wrap;gap:6px}
.ptanx .it{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:3px 4px 3px 10px;font-size:12.5px;font-weight:500;color:var(--fg);background:var(--field);word-break:break-all}
.ptanx .it.comimg{border-radius:10px;padding:4px 4px 4px 4px}.ptanx .it img.mini{width:56px;height:56px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:6px;cursor:zoom-in;flex:none}
.ptanx .it button{border:0;background:none;padding:0 6px;font-size:15px;color:var(--muted);min-height:0}
.ptleg{display:flex;gap:8px;align-items:stretch}.ptleg select{flex:1;min-width:0}
.ptleg .ptman{flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;min-height:36px;padding:0;border-radius:8px;border:1px solid var(--accent);background:transparent;color:var(--accent-text);cursor:pointer}
.ptleg .ptman:hover{background:var(--accent);color:var(--accent-fg)}.ptleg .ptman[hidden]{display:none}.ptleg .ptman svg{width:20px;height:20px;min-width:20px;flex:none}
.ptanx .anxbts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ptanx .bt{align-self:flex-start;cursor:pointer;border:1px dashed var(--line);border-radius:8px;padding:6px 12px;font-size:13px;font-weight:600;color:var(--purple)}
.ptanx .cst{font-size:12.5px;font-weight:500}.ptanx .cst.ok{color:#2f8f57}.ptanx .cst.bad{color:var(--danger)}.ptanx .cst:empty{display:none}.ptanx .ccnpj{display:block;margin-top:4px}.ptanx .ccnpj.alerta{background:#fde2e1;color:#9b1c1c;border-left:4px solid #d93025;border-radius:4px;padding:6px 10px;font-weight:600}.ptanx .cst.venc{display:block;background:#fff3c4;color:#6b4e00;border-left:4px solid #e0a800;border-radius:4px;padding:6px 10px;margin-top:4px}
.ptbtns{display:flex;gap:8px;flex-wrap:wrap}
.dgnav.pttrava{opacity:.55;cursor:not-allowed}.dgnav.pttrava .pttrv{margin-left:auto;flex:none;width:14px;height:14px;opacity:.8}.dgnav.pttrava .pttrv+.dgm{margin-left:6px}
.ptpfoot{display:flex;justify-content:flex-end;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap}.ptpfoot .hint{font-size:12.5px}
.pthist{font-size:12px;color:var(--muted);font-weight:400}
.dgm.ok,.dgm.parcial,.dgm.vazio{flex:none}
.dgm.falta{border:2px solid #d69e2e}
.ptauto{font-size:11.5px;font-weight:500;color:var(--muted)}
/* 1.12.51: confirmação do Regime Tributário pelo vendedor */
.ptregok{align-self:flex-start;margin-top:6px;border:1px solid var(--line);border-radius:999px;background:var(--field);color:var(--fg);font:inherit;font-size:12.5px;font-weight:600;padding:5px 12px;cursor:pointer;min-height:0}
.ptregok[aria-pressed=true]{background:color-mix(in srgb,#2f855a 14%,var(--field));border-color:#2f855a;color:#2f855a}
.ptregok.erro{border-color:var(--danger);box-shadow:0 0 0 1px var(--danger);color:var(--danger)}
.ptauto.ok{color:var(--ok-text)}.ptauto.erro{color:var(--danger)}.ptcnpjmsg:empty,.ptiemsg:empty{display:none}
.ptsefaz{margin-top:6px}.ptsefaz.sobre button[data-cartao]{outline:2px dashed var(--accent-text);outline-offset:2px}
.ptsoc{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px;font-size:12px}.ptsoc small{color:var(--muted);font-weight:400}.ptsoc button{font:inherit;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;border:1px solid var(--line);background:var(--chip-bg);color:var(--chip-fg);cursor:pointer}
.ptctt{align-items:flex-start}.ptctt>small{flex-basis:100%}.ptctt button{display:flex;flex-direction:column;align-items:flex-start;gap:1px;max-width:100%;min-width:0;text-align:left;line-height:1.25;padding:5px 10px;border-radius:8px}.ptctt button b,.ptctt button small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ptctt button b{font-weight:600}.ptctt button small{font-size:11px;font-weight:400;color:var(--muted);margin:0}
.ptbwrap{position:relative;display:block}.ptbwrap input{width:100%;box-sizing:border-box;padding-right:34px!important}.ptbseta{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--muted);font-size:14px;cursor:pointer;padding:4px 8px;line-height:1}.ptbanco.outro .ptbseta{display:none}.ptblista{position:fixed;z-index:10000;box-sizing:border-box;max-height:260px;overflow-y:auto;margin:0;padding:4px;list-style:none;background:var(--field);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18)}.ptblista li{padding:8px 10px;border-radius:6px;font-size:13.5px;font-weight:400;color:var(--fg);cursor:pointer;text-align:left}.ptblista li:hover,.ptblista li.foco{background:color-mix(in srgb,var(--accent,#652C90) 12%,transparent)}.ptblista li.sel{font-weight:600;color:var(--accent-text)}.ptblista li.vazio{color:var(--muted);cursor:default;background:none}.ptblista li.ptcria{color:var(--accent-text);font-weight:600;border-top:1px solid var(--line);border-radius:0 0 6px 6px;margin-top:2px}.ptblista li.ptcria:first-child{border-top:0;margin-top:0}.ptblista li.ptcria b{font-weight:700}
.ptf .ptmesmo{display:flex!important;flex-direction:row!important;align-items:center;justify-content:flex-start;align-self:flex-start;gap:6px;font-size:12.5px;font-weight:500;color:var(--fg);cursor:pointer;text-align:left}.ptf .ptmesmo input{accent-color:var(--accent,#652C90);width:16px!important;min-width:0;height:16px;margin:0;padding:0;flex:none}
.ptgrid input[readonly]{opacity:.75}
.ptbnota{background:color-mix(in srgb,var(--accent) 8%,transparent);border-left:3px solid var(--accent);border-radius:6px;padding:8px 12px;color:var(--fg);line-height:1.45}
.ptbtit{margin:4px 0 -2px;padding-top:12px;border-top:1px solid var(--line);font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent-text)}
.ptbsub{grid-column:1/-1;margin:6px 0 -6px;font-size:12.5px;font-weight:700;color:var(--muted)}
.ptcfc{font-size:12px;font-weight:600;color:var(--accent-text);margin-top:4px;align-self:flex-start}
/* Lista de itens de um Sim/Não (ex.: PDV Móvel: quantos + adquirente, várias linhas) */
.ptlista{display:flex;flex-direction:column;gap:8px}
.ptlrow{display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px 12px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--raio-sm,8px);background:var(--surface-2,var(--field))}
.ptlrow>.ptf,.ptlrow>.ptdw>.ptf{flex:1 1 200px}
.ptlrow>.ptf.ptlqtd{flex:0 1 120px}.ptlrow>.ptf.ptlqtd input{text-align:center}
.ptlnum{flex:none;align-self:center;min-width:26px;height:26px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:color-mix(in srgb,var(--accent,#652C90) 16%,transparent);color:var(--accent-text)}
.ptlrm{flex:none;width:38px;height:38px;min-height:0;padding:0;border-radius:var(--raio-sm,8px);border:1px solid var(--line);background:none;color:var(--muted);font-size:18px;line-height:1;cursor:pointer}
.ptlrm:hover{color:var(--danger);border-color:var(--danger)}.ptlrm[hidden]{display:none}
.ptladd{align-self:flex-start;cursor:pointer;border:1px dashed var(--accent-text);border-radius:var(--raio-sm,8px);background:none;padding:7px 14px;font:inherit;font-size:13px;font-weight:600;color:var(--accent-text);min-height:0}
.ptladd:hover{background:color-mix(in srgb,var(--accent,#652C90) 10%,transparent)}
@media (max-width:560px){.ptlrow>.ptf,.ptlrow>.ptf.ptlqtd{flex:1 1 100%}.ptlnum{order:-2;align-self:center}.ptlrm{order:-1;margin-left:auto;width:34px;height:34px}}
`;
  function estilos() { if (document.getElementById('ptCss')) return; const s = document.createElement('style'); s.id = 'ptCss'; s.textContent = css; document.head.appendChild(s); }

  /* ---------- Campos configuráveis (usados no Pré TASK e nos módulos do TASK) ---------- */
  const ehOutro = v => /^outr[oa]s?(\b|$)/i.test(String(v || '').trim());
  const opsDe = c => { let o = String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean); if (c.tipo === 'opcoes' && /bandeir/i.test(c.label || '')) o = opsBandeira(o); if (c.outros && !o.some(ehOutro)) o.push('Outros'); return o; };
  // "Qual bandeira": além das opções dos Parâmetros, entram as bandeiras do cadastro Logos das Bandeiras e as fixas abaixo
  // (WATT), antes de Potencial/Outra. Assim uma bandeira nova aparece sem editar o campo.
  const BAND_FIXAS = ['WATT'];
  function opsBandeira(o) {
    const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^bandeira\s+/, '').trim();
    const novos = ((BAND_LOGOS || LOGOS_PADRAO).map(x => String(x.nome || '').trim())).concat(BAND_FIXAS).filter(x => x && !o.some(y => n(y) === n(x)));
    const uniq = novos.filter((x, i) => novos.findIndex(y => n(y) === n(x)) === i); if (!uniq.length) return o;
    const j = o.findIndex(x => /potencial|^outr/i.test(n(x))), r = o.slice(); r.splice(j < 0 ? r.length : j, 0, ...uniq); return r;
  }
  const TIPOIN = { data: 'type="date"', numero: 'type="number" min="0"', email: 'type="email"', telefone: 'inputmode="tel"', cpf: 'inputmode="numeric"', cnpj: 'inputmode="numeric"', cep: 'inputmode="numeric"' };
  // Manual de extração do Sistema Legado (Parâmetros Pré TASK > Manuais de extração, só o ADM configura):
  // o ícone ao lado do campo aparece quando o sistema escolhido tem manual (arquivo ou link)
  const ehLegado = c => c.tipo === 'opcoes' && /legado/i.test(c.label || '');
  const MAN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>';
  const manuais = () => (C && C.cfg4 && C.cfg4.manuaisLegado) || {};
  const manualDe = sis => { const m = manuais()[String(sis || '').trim()]; return m && (m.link || (m.arq && m.arq.id)) ? m : null; };
  const manBtn = (key, val) => `<button type="button" class="ptman" data-manual="${esc(key)}" title="Manual de extração dos dados" aria-label="Abrir o manual de extração dos dados deste sistema"${manualDe(val) ? '' : ' hidden'}>${MAN_SVG}</button>`;
  async function abrirManual(sis, btn) {
    const m = manualDe(sis); if (!m) return;
    if (m.link) { window.open(m.link, '_blank', 'noopener'); return; }
    const w = window.open('', '_blank'); // abre já no toque (o navegador não bloqueia) e recebe o arquivo quando chegar
    const { F, db } = C || {};
    try {
      if (btn) btn.disabled = true;
      const ps = await F.getDocs(F.collection(db, 'manuais_legado', m.arq.id, 'partes'));
      const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('').replace(/\s/g, ''); if (!b64) throw new Error('vazio');
      const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], { type: m.arq.tipo || 'application/pdf' }));
      if (w) w.location.href = url; else window.open(url, '_blank');
    } catch (e) { if (w) w.close(); alertaMan('Não foi possível abrir o manual agora. Tente de novo em instantes.', btn); }
    finally { if (btn) btn.disabled = false; }
  }
  const alertaMan = (t, btn) => { const l = btn && btn.closest('.ptf'); if (!l) return; let p = l.querySelector('.ptmanerro'); if (!p) { p = document.createElement('small'); p.className = 'ptmanerro hint'; l.appendChild(p); } p.textContent = t; setTimeout(() => p.remove(), 6000); };
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('button[data-manual]'); if (!b) return; const sel = b.parentElement.querySelector('select'); abrirManual(sel ? sel.value : '', b); });
  // Adquirente (1.12.32): o que foi digitado quando o campo era texto livre aparece já na opção da lista (ex.: "cielo" → Cielo);
  // sem opção que sirva, vai para Outros com o texto no "Qual?". Grava assim no próximo salvar.
  // Integrador Pix (1.12.34) também: o banco digitado antes aparece na opção da lista (sem Outros, fica como estava se não casar)
  const ehAdq = c => c.tipo === 'opcoes' && ((/adquirente/i.test(c.label || '') && !/\bbanco\b/i.test(c.label || '')) || /integrador\s+pix/i.test(c.label || ''));
  function valAdq(c, ops, val) {
    const t = String(val ?? '').trim(); if (!t || !ehAdq(c) || ops.includes(t) || ehOutro(t.split(':')[0])) return val;
    // 1.12.88: nome da lista antiga do Integrador PIX (Software Express) → nome da lista nova (ex.: Itaú → Itaú Unibanco S.A)
    const ant = (window.INTEGRADORES_PIX_ANTIGOS || {})[t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()];
    if (ant && ops.includes(ant)) return ant;
    const m = window.casarAdquirente ? window.casarAdquirente(ops, t) : '', ou = ops.find(ehOutro);
    return m || (ou ? ou + ': ' + t : val);
  }
  // c: definição do campo; key: chave completa (com prefixo de filial); v: valores atuais; anx: estado dos anexos
  function campoHtml(c, key, v, anx) {
    const star = c.req ? ' <b>*</b>' : '', lab = `<span>${esc(c.label)}${star}</span>`, val = v[key] == null ? '' : v[key], val0 = val;
    const full = c.tipo === 'textolongo' || c.full ? ' full' : '';
    if (c.tipo === 'anexo' || c.tipo === 'arquivo') {
      const st = anx[key] = anx[key] || { salvos: Array.isArray(val) ? val.slice() : [], novos: [], senha: v[key + '__senha'] || '', label: c.label }; st.accept = c.accept || '';
      return `<div class="ptf full ptanx" data-anx="${esc(key)}">${lab}<div class="lista"></div><div class="anxbts"><label class="bt">📎 Escolher arquivos<input type="file" multiple hidden data-anxin="${esc(key)}"${c.accept ? ` accept="${esc(c.accept)}"` : ''}></label>${window.colarNoCampo && window.colarNoCampo(c.label, c.accept) ? window.colarBotao('bt') : ''}</div><label class="ptf ptpfx" hidden><span>Senha do certificado (.pfx)</span>${(window.olhoSenha || (h => h))(`<input type="password" data-pfx="${esc(key)}" value="${esc(st.senha)}" autocomplete="off" style="max-width:260px">`)}<span class="cst"></span><span class="cst ccnpj"></span></label></div>`;
    }
    if (c.tipo === 'nota') return `<p class="ptnote full ptbnota">${esc(c.label)}</p>`;
    if (c.tipo === 'titulo') return `<p class="ptbsub full">${esc(c.label)}</p>`; // subtítulo (1.12.38), sem resposta
    if (c.tipo === 'textolongo') return `<label class="ptf full">${lab}<textarea data-pk="${esc(key)}" rows="3"${c.ph ? ` placeholder="${esc(c.ph)}"` : ''}>${esc(val)}</textarea></label>`;
    if (c.tipo === 'simnao') return `<div class="ptf${full}">${lab}<div class="ptseg" data-pk="${esc(key)}" data-seg="1">${['Sim', 'Não'].map(o => `<button type="button" data-v="${o}" aria-pressed="${val === o}">${o}</button>`).join('')}</div></div>`;
    if (c.tipo === 'opcoes' || c.tipo === 'multicond') {
      const ops = c.tipo === 'multicond' ? String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean) : opsDe(c);
      const val = valAdq(c, ops, val0);
      const base = ops.find(o => o === val) || (ehOutro(String(val).split(':')[0]) ? ops.find(ehOutro) : '');
      const outro = base && ehOutro(base) ? String(val).replace(/^[^:]*:\s*/, '') : '';
      // valor salvo que saiu da lista dos Parâmetros (ex.: sistema legado antigo): continua aparecendo, selecionado
      const fora = c.tipo === 'opcoes' && val && !base ? String(val) : '';
      let h = `<label class="ptf${full}">${lab}${ehLegado(c) ? '<span class="ptleg">' : ''}<select data-pk="${esc(key)}"><option value="">Escolha</option>${ops.map(o => `<option${o === base ? ' selected' : ''}>${esc(o)}</option>`).join('')}${fora ? `<option selected>${esc(fora)}</option>` : ''}</select>${ehLegado(c) ? manBtn(key, val) + '</span>' : ''}${c.tipo === 'opcoes' && ops.some(ehOutro) ? `<input data-outro="${esc(key)}" placeholder="Qual?" value="${esc(outro)}">` : ''}</label>`;
      if (c.tipo === 'opcoes' && String(c.detalhe || '').trim()) h += `<label class="ptf full" data-det="${esc(key)}"><span>${esc(c.detalhe)}</span><textarea data-pk="${esc(key)}__det" rows="3">${esc(v[key + '__det'] || '')}</textarea></label>`;
      if (c.tipo === 'multicond') {
        const pref = key.slice(0, key.length - c.k.length);
        h += ops.map(op => { const xs = ((c.cond || {})[op] || []).filter(x => x.tipo !== 'filiais'); return xs.length ? `<div class="ptdw" data-cond="${esc(key)}" data-op="${esc(op)}">${xs.map(x => campoHtml(x, pref + x.k, v, anx)).join('')}</div>` : ''; }).join('');
      }
      return h;
    }
    if ((c.tipo || 'texto') === 'texto' && ehBanco(c)) {
      // Qual Banco: lista da FEBRABAN (código + nome) com busca; "Outro banco" libera digitar um que não está na lista
      const fora = !!String(val).trim() && !(window.BANCOS_FEBRABAN || []).includes(String(val).trim());
      return `<div class="ptf${full} ptbanco${fora ? ' outro' : ''}">${lab}<div class="ptbwrap"><input data-pk="${esc(key)}" data-tipo="texto" data-banco value="${esc(val)}" placeholder="${fora ? 'Digite o nome do banco' : 'Digite o nome ou o código do banco'}" autocomplete="off" role="combobox" aria-expanded="false"><button type="button" class="ptbseta" data-bancoseta tabindex="-1" aria-label="Abrir lista de bancos">▾</button><ul class="ptblista" role="listbox" hidden></ul></div><label class="ptmesmo"><input type="checkbox" data-bancooutro${fora ? ' checked' : ''}> <span>Outro banco (não está na lista)</span></label></div>`;
    }
    if (c.tipo === 'link') return `<label class="ptf${full}">${lab}<input data-pk="${esc(key)}" type="url" value="${esc(val)}" placeholder="https://"></label>`;
    return `<label class="ptf${full}">${lab}<input data-pk="${esc(key)}" data-tipo="${esc(c.tipo || 'texto')}" ${TIPOIN[c.tipo] || ''} value="${esc(val)}"${c.ph ? ` placeholder="${esc(c.ph)}"` : ''}></label>`;
  }
  // Campo de banco: rótulo com "banco" (Qual Banco, Banco ou adquirente do PIX), sem ser agência, conta, carteira ou convênio
  const ehBanco = c => /\bbanco\b/i.test(c.label || '') && !/ag[eê]ncia|conta|carteira|conv[eê]nio/i.test(c.label || '');
  // Lista de bancos própria (o datalist do navegador só mostrava o banco já escolhido e não deixava trocar)
  const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function abrirBancos(inp, filtrar) {
    const box = inp.closest('.ptbanco'); if (!box || box.classList.contains('outro')) return;
    const ul = box.querySelector('.ptblista'), todos = window.BANCOS_FEBRABAN || [], v = inp.value.trim();
    const q = filtrar && !todos.includes(v) ? semAcento(v) : '';
    const itens = q ? todos.filter(b => semAcento(b).includes(q)) : todos;
    ul.innerHTML = itens.length ? itens.map(b => `<li role="option" data-banco-op="${esc(b)}"${b === v ? ' class="sel" aria-selected="true"' : ''}>${esc(b)}</li>`).join('') : '<li class="vazio">Nenhum banco encontrado. Se não estiver na lista, marque "Outro banco".</li>';
    ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); posBancos(inp);
    const sel = ul.querySelector('.sel'); ul.scrollTop = sel ? Math.max(0, sel.offsetTop - 60) : 0;
  }
  // A lista fica em position:fixed para não ser cortada pelo cartão; abre para cima quando falta espaço embaixo
  function posBancos(inp) {
    const ul = inp.closest('.ptbanco').querySelector('.ptblista'), r = inp.getBoundingClientRect(), vh = window.innerHeight;
    const baixo = vh - r.bottom - 8, cima = r.top - 8, alto = Math.min(260, Math.max(baixo, cima) - 4), up = baixo < 180 && cima > baixo;
    ul.style.left = r.left + 'px'; ul.style.width = r.width + 'px'; ul.style.maxHeight = Math.max(120, alto) + 'px';
    if (up) { ul.style.top = ''; ul.style.bottom = (vh - r.top + 4) + 'px'; } else { ul.style.bottom = ''; ul.style.top = (r.bottom + 4) + 'px'; }
  }
  function fecharBancos(box) { const ul = box && box.querySelector('.ptblista'); if (!ul || ul.hidden) return; ul.hidden = true; const inp = box.querySelector('input[data-banco]'); if (inp) inp.setAttribute('aria-expanded', 'false'); }
  function escolherBanco(inp, b) { inp.value = b; inp.classList.remove('erro', 'falta'); fecharBancos(inp.closest('.ptbanco')); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
  function ligarBancos(root) {
    const reposicionar = ev => { if (ev && ev.target && ev.target.closest && ev.target.closest('.ptblista')) return; root.querySelectorAll('.ptblista:not([hidden])').forEach(ul => posBancos(ul.closest('.ptbanco').querySelector('input[data-banco]'))); };
    window.addEventListener('scroll', reposicionar, true); window.addEventListener('resize', reposicionar);
    root.addEventListener('focusin', ev => { if (ev.target.matches && ev.target.matches('input[data-banco]')) abrirBancos(ev.target, false); });
    root.addEventListener('focusout', ev => { if (!ev.target.matches || !ev.target.matches('input[data-banco]')) return; const box = ev.target.closest('.ptbanco'); setTimeout(() => { if (!box.contains(document.activeElement)) fecharBancos(box); }, 150); });
    root.addEventListener('input', ev => { if (ev.target.matches && ev.target.matches('input[data-banco]') && ev.isTrusted) abrirBancos(ev.target, true); });
    root.addEventListener('mousedown', ev => {
      const op = ev.target.closest('[data-banco-op]'); if (op) { ev.preventDefault(); escolherBanco(op.closest('.ptbanco').querySelector('input[data-banco]'), op.dataset.bancoOp); return; }
      if (ev.target.closest('.ptblista')) { ev.preventDefault(); return; }
      const seta = ev.target.closest('[data-bancoseta]'); if (seta) { ev.preventDefault(); const box = seta.closest('.ptbanco'), inp = box.querySelector('input[data-banco]'); if (box.querySelector('.ptblista').hidden) { inp.focus(); abrirBancos(inp, false); } else fecharBancos(box); }
    });
    root.addEventListener('click', ev => { if (ev.target.matches && ev.target.matches('input[data-banco]') && ev.target.closest('.ptbanco').querySelector('.ptblista').hidden) abrirBancos(ev.target, false); });
    root.addEventListener('keydown', ev => {
      const inp = ev.target; if (!inp.matches || !inp.matches('input[data-banco]')) return; const box = inp.closest('.ptbanco'), ul = box.querySelector('.ptblista');
      if (ev.key === 'Escape') { if (!ul.hidden) { ev.preventDefault(); ev.stopPropagation(); fecharBancos(box); } return; }
      if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp' && ev.key !== 'Enter') return;
      if (ul.hidden) { if (ev.key !== 'Enter') { ev.preventDefault(); abrirBancos(inp, false); } return; }
      const ops = [...ul.querySelectorAll('[data-banco-op]')]; if (!ops.length) return; ev.preventDefault();
      let i = ops.findIndex(o => o.classList.contains('foco'));
      if (ev.key === 'Enter') { const o = ops[i < 0 ? 0 : i]; escolherBanco(inp, o.dataset.bancoOp); return; }
      if (i < 0) i = ops.findIndex(o => o.classList.contains('sel'));
      i = ev.key === 'ArrowDown' ? Math.min(ops.length - 1, i + 1) : Math.max(0, i - 1);
      ops.forEach((o, j) => o.classList.toggle('foco', j === i)); ops[i].scrollIntoView({ block: 'nearest' });
    });
  }
  /* ---------- Central que recebe a filial (Filial Nova em Central): busca por nome e "Criar Central" ---------- */
  // A lista junta as Centrais dos cards do TASK e a coleção centrais (Firestore). Quem lê o TASK (ADM, TASK) copia para
  // a coleção as que faltam, para o vendedor e o gerente, que não leem o TASK, também acharem todas.
  // Criar uma Central nova ali mesmo: só ADM e gerente de revenda (regra em firestore.rules, match /centrais). Só o nome.
  // Mesma Central = mesmo nome sem acento, maiúsculas, pontuação e sem o "Central" do começo ("Central Dal Ri" = "dal-ri" = "DAL RI").
  // O id do documento sai dessa chave (central-dal-ri), então o banco também não aceita duas com o mesmo nome.
  const chaveCentral = n => { const k = semAcento(n).replace(/[^a-z0-9]+/g, ' ').trim(), s = k.replace(/^central\b\s*/, ''); return s || k; };
  const idCentral = n => { const k = chaveCentral(n); return k ? ('central-' + k.replace(/ /g, '-')).slice(0, 120) : ''; };
  const nomeCentralNovo = t => { const n = String(t || '').replace(/\s+/g, ' ').trim(); return !n ? '' : /^central\b/i.test(n) ? 'Central' + n.slice(7) : 'Central ' + n; };
  function juntarCentrais(a, b) {
    const m = new Map(); [...a, ...b].forEach(n => { n = String(n || '').trim(); const k = chaveCentral(n); if (k && !m.has(k)) m.set(k, n); });
    return [...m.values()].sort((x, y) => x.localeCompare(y, 'pt-BR'));
  }
  function copiarCentrais(F, db, nomes, ids) {
    const falta = nomes.filter(n => n.length >= 3 && n.length <= 80 && idCentral(n) && !ids.has(idCentral(n))).slice(0, 400); if (!falta.length || !F.writeBatch) return;
    const pf = (C && C.perfil) || {}; if (!pf.uid) return;
    try { const b = F.writeBatch(db); falta.forEach(nome => b.set(F.doc(db, 'centrais', idCentral(nome)), { nome, criadoEm: F.serverTimestamp(), criadoPor: pf.nome || pf.email || '', criadoPorUid: pf.uid, origem: 'task' })); b.commit().catch(() => {}); } catch (e) {}
  }
  function podeCriarCentral() {
    const pf = C && C.perfil, fb = window.argoFb || {}, uid = (pf && pf.uid) || '';
    if (temPapel(pf, 'adm') || fb.admin) return true;
    const r = fb.revenda, gs = !r ? [] : Array.isArray(r.gerentes) ? r.gerentes : r.gerente ? [r.gerente] : [];
    return !!uid && !!(pf && pf.revenda) && gs.includes(uid);
  }
  const centralNaLista = v => { const k = chaveCentral(v); return !!k && (C.centrais || []).find(n => chaveCentral(n) === k) || ''; };
  function centralHtml(P) {
    const pode = podeCriarCentral(), v = P.centralExistente || '';
    if (!C.centrais.length && !pode) return `<label class="ptf"><span>Central que recebe a filial <b>*</b></span><input data-hk="centralExistente" value="${esc(v)}" placeholder="Nome da Central já existente"></label>`;
    return `<div class="ptf ptcen"><span>Central que recebe a filial <b>*</b></span><div class="ptbwrap"><input data-hk="centralExistente" data-cen value="${esc(v)}" placeholder="Digite para buscar a Central" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list"><button type="button" class="ptbseta" data-censeta tabindex="-1" aria-label="Abrir lista de Centrais">▾</button><ul class="ptblista" role="listbox" hidden></ul></div><small class="ptauto">${pode ? 'Digite parte do nome para buscar. Não achou? Digite o nome e toque em Criar Central.' : 'Digite parte do nome e escolha na lista.'}</small></div>`;
  }
  function abrirCentrais(inp) {
    const wrap = inp.closest('.ptbwrap'), ul = wrap.querySelector('.ptblista'), todos = C.centrais || [], v = inp.value.trim(), exato = centralNaLista(v);
    const ws = exato ? [] : semAcento(v).split(/\s+/).filter(Boolean);
    const repete = exato && exato !== v; // digitou o nome de uma que já existe (outro jeito de escrever): mostra só ela
    const itens = repete ? [exato] : ws.length ? todos.filter(n => { const a = semAcento(n); return ws.every(w => a.includes(w)); }) : todos;
    const novo = nomeCentralNovo(v), criar = podeCriarCentral() && !exato && novo.length >= 11 && novo.length <= 80 && !centralNaLista(novo);
    ul.innerHTML = (repete && podeCriarCentral() ? '<li class="vazio">Já existe uma Central com esse nome. Escolha ela:</li>' : '') + itens.map(n => `<li role="option" data-cen-op="${esc(n)}"${n === exato ? ' class="sel" aria-selected="true"' : ''}>${esc(n)}</li>`).join('')
      + (!itens.length && !criar ? `<li class="vazio">${todos.length ? 'Nenhuma Central com esse nome.' : 'Nenhuma Central cadastrada ainda.'}${podeCriarCentral() ? ' Digite o nome para criar.' : ' Peça ao gerente da revenda ou ao ADM para criar.'}</li>` : '')
      + (criar ? `<li role="option" class="ptcria" data-cen-novo="${esc(novo)}">+ Criar <b>${esc(novo)}</b></li>` : '');
    ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); posCentrais(inp);
    const sel = ul.querySelector('.sel'); ul.scrollTop = sel ? Math.max(0, sel.offsetTop - 60) : 0;
  }
  function posCentrais(inp) {
    const ul = inp.closest('.ptbwrap').querySelector('.ptblista'), r = inp.getBoundingClientRect(), vh = window.innerHeight;
    const baixo = vh - r.bottom - 8, cima = r.top - 8, alto = Math.min(260, Math.max(baixo, cima) - 4), up = baixo < 180 && cima > baixo;
    ul.style.left = r.left + 'px'; ul.style.width = r.width + 'px'; ul.style.maxHeight = Math.max(120, alto) + 'px';
    if (up) { ul.style.top = ''; ul.style.bottom = (vh - r.top + 4) + 'px'; } else { ul.style.bottom = ''; ul.style.top = (r.bottom + 4) + 'px'; }
  }
  function fecharCentrais(wrap) { const ul = wrap && wrap.querySelector('.ptblista'); if (!ul || ul.hidden) return; ul.hidden = true; const inp = wrap.querySelector('input[data-cen]'); if (inp) inp.setAttribute('aria-expanded', 'false'); }
  function escolherCentral(inp, n) { inp.value = n; inp.classList.remove('erro', 'falta'); fecharCentrais(inp.closest('.ptbwrap')); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
  async function criarCentral(inp, nome) {
    const ja = centralNaLista(nome); if (ja) { escolherCentral(inp, ja); return; }
    const id = idCentral(nome), { F, db } = C, pf = C.perfil || {}; if (!id || !pf.uid) return;
    fecharCentrais(inp.closest('.ptbwrap')); inp.disabled = true; msg('Criando ' + nome + '…');
    try {
      const ref = F.doc(db, 'centrais', id);
      // Já existe uma com esse nome (criada por outra pessoa e ainda fora da lista desta tela)? Usa a existente, não cria outra
      const antes = await F.getDoc(ref).catch(() => null);
      if (antes && antes.exists()) { const n = String(antes.data().nome || nome).trim(); C.centrais = juntarCentrais(C.centrais, [n]); inp.disabled = false; escolherCentral(inp, centralNaLista(n) || n); msg('Já existe a ' + n + '. Ela foi escolhida, sem criar outra.'); return; }
      try { await F.setDoc(ref, { nome, criadoEm: F.serverTimestamp(), criadoPor: pf.nome || pf.email || '', criadoPorUid: pf.uid, origem: 'pretask' }); }
      catch (e) { const r = await F.getDoc(ref).catch(() => null); if (!r || !r.exists()) throw e; nome = String(r.data().nome || nome).trim(); } // já existia (criada por outra pessoa agora há pouco)
      C.centrais = juntarCentrais(C.centrais, [nome]);
      inp.disabled = false; escolherCentral(inp, centralNaLista(nome) || nome);
      msg(nome + ' criada. Ela já aparece na lista para toda a equipe.');
    } catch (e) { inp.disabled = false; msg('Não consegui criar a Central (' + ((e && (e.code || e.message)) || 'erro') + '). Tente de novo.'); }
  }
  function ligarCentrais(root) {
    const reposicionar = ev => { if (ev && ev.target && ev.target.closest && ev.target.closest('.ptblista')) return; root.querySelectorAll('.ptcen .ptblista:not([hidden])').forEach(ul => posCentrais(ul.closest('.ptbwrap').querySelector('input[data-cen]'))); };
    window.addEventListener('scroll', reposicionar, true); window.addEventListener('resize', reposicionar);
    const eh = el => el && el.matches && el.matches('input[data-cen]');
    root.addEventListener('focusin', ev => { if (eh(ev.target)) abrirCentrais(ev.target); });
    root.addEventListener('focusout', ev => { if (!eh(ev.target)) return; const wrap = ev.target.closest('.ptbwrap'); setTimeout(() => { if (!wrap.contains(document.activeElement)) fecharCentrais(wrap); }, 150); });
    root.addEventListener('input', ev => { if (eh(ev.target) && ev.isTrusted) abrirCentrais(ev.target); });
    root.addEventListener('mousedown', ev => {
      const box = ev.target.closest && ev.target.closest('.ptcen'); if (!box) return; const inp = box.querySelector('input[data-cen]');
      const op = ev.target.closest('[data-cen-op]'); if (op) { ev.preventDefault(); escolherCentral(inp, op.dataset.cenOp); return; }
      const nv = ev.target.closest('[data-cen-novo]'); if (nv) { ev.preventDefault(); criarCentral(inp, nv.dataset.cenNovo); return; }
      if (ev.target.closest('.ptblista')) { ev.preventDefault(); return; }
      if (ev.target.closest('[data-censeta]')) { ev.preventDefault(); if (inp.disabled) return; if (box.querySelector('.ptblista').hidden) { inp.focus(); abrirCentrais(inp); } else fecharCentrais(inp.closest('.ptbwrap')); }
    });
    root.addEventListener('click', ev => { if (eh(ev.target) && ev.target.closest('.ptbwrap').querySelector('.ptblista').hidden) abrirCentrais(ev.target); });
    root.addEventListener('keydown', ev => {
      const inp = ev.target; if (!eh(inp)) return; const wrap = inp.closest('.ptbwrap'), ul = wrap.querySelector('.ptblista');
      if (ev.key === 'Escape') { if (!ul.hidden) { ev.preventDefault(); ev.stopPropagation(); fecharCentrais(wrap); } return; }
      if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp' && ev.key !== 'Enter') return;
      if (ul.hidden) { if (ev.key !== 'Enter') { ev.preventDefault(); abrirCentrais(inp); } return; }
      const ops = [...ul.querySelectorAll('[data-cen-op],[data-cen-novo]')]; if (!ops.length) return; ev.preventDefault();
      let i = ops.findIndex(o => o.classList.contains('foco'));
      if (ev.key === 'Enter') { const o = ops[i < 0 ? 0 : i]; if (o.dataset.cenNovo) criarCentral(inp, o.dataset.cenNovo); else escolherCentral(inp, o.dataset.cenOp); return; }
      if (i < 0) i = ops.findIndex(o => o.classList.contains('sel'));
      i = ev.key === 'ArrowDown' ? Math.min(ops.length - 1, i + 1) : Math.max(0, i - 1);
      ops.forEach((o, j) => o.classList.toggle('foco', j === i)); ops[i].scrollIntoView({ block: 'nearest' });
    });
  }
  // Lista de itens (1.12.19): Sim/Não com "lista" (ex.: PDV Móvel, Cartões Frota). Com Sim, os campos logo abaixo dele
  // (ex.: Quantos + Adquirente) viram linhas, e "+ Adicionar" lança mais uma. A 1ª linha usa as chaves de sempre (o que já
  // estava preenchido aparece nela); as outras usam chave__2, chave__3… Para na próxima pergunta Sim/Não, no campo solto
  // e nos campos com condição própria ou anexo.
  const kLin = (k, r) => r ? k + '__' + (r + 1) : k;
  function gruposLista(campos) {
    const gs = [], dep = new Map();
    campos.forEach((c, i) => {
      if (!(c.lista && c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0))) return;
      const deps = [];
      for (let j = i + 1; j < campos.length; j++) {
        const x = campos[j];
        if (x.solto || x.tipo === 'simnao' || ((x.tipo === 'anexo' || x.tipo === 'arquivo') && !x.naLinha) || x.tipo === 'nota' || x.tipo === 'titulo' || x.tipo === 'multicond' || x.seSim || x.seNao || x.seOpcao || x.naoBranca || x.bandTit) break;
        deps.push(x);
      }
      if (!deps.length) return;
      const g = { sn: c, deps }; gs.push(g); deps.forEach(x => dep.set(x.k, g));
    });
    return { gs, dep };
  }
  const ehQtd = c => c.tipo === 'numero' || /^\s*(quant|qtd|qtde)/i.test(c.label || '');
  const temValor = x => Array.isArray(x) ? x.length : String(x ?? '').trim() !== '';
  const nLinhas = (g, pref, v) => { let r = 1; while (r < 200 && g.deps.some(c => temValor(v[pref + kLin(c.k, r)]))) r++; return r; };
  const nomeItem = g => { const c = g.deps.find(x => !ehQtd(x)) || g.deps[0], l = String(c.label || 'item').trim(); return l.charAt(0).toLowerCase() + l.slice(1); };
  const LISTAS = new Map(); // chave do Sim/Não (com prefixo de filial) → grupo, para o "+ Adicionar"
  function linhaHtml(g, pref, v, anx, r, n) {
    return `<div class="ptlrow" data-lr="${r}"><span class="ptlnum" aria-hidden="true">${r + 1}</span>${g.deps.map(c => { const h = campoHtml(c, pref + kLin(c.k, r), v, anx); return ehQtd(c) ? h.replace(/^<label class="ptf/, '<label class="ptf ptlqtd') : h; }).join('')}<button type="button" class="ptlrm" data-ptlrm aria-label="Remover ${esc(nomeItem(g))} ${r + 1}" title="Remover esta linha"${n > 1 ? '' : ' hidden'}>×</button></div>`;
  }
  function listaHtml(g, pref, v, anx) {
    const key = pref + g.sn.k, n = nLinhas(g, pref, v); LISTAS.set(key, { g, pref, anx });
    let h = ''; for (let r = 0; r < n; r++) h += linhaHtml(g, pref, v, anx, r, n);
    return `<div class="ptlista full" data-lista="${esc(key)}">${h}<button type="button" class="ptladd" data-ptladd>+ Adicionar ${esc(nomeItem(g))}</button></div>`;
  }
  // Valores digitados nas linhas (como estão na tela), para redesenhar depois de remover uma
  function valoresLista(box) {
    const v = {}; box.querySelectorAll('[data-pk]').forEach(el => { let x = el.dataset.seg ? (el.querySelector('[aria-pressed=true]')?.dataset.v || '') : el.value; const o = box.querySelector(`[data-outro="${CSS.escape(el.dataset.pk)}"]`); if (o && x && o.value.trim()) x += ': ' + o.value.trim(); v[el.dataset.pk] = x; }); return v;
  }
  function redesenharLista(box, v, n) {
    const L = LISTAS.get(box.dataset.lista); if (!L) return;
    box.querySelectorAll('.ptlrow').forEach(x => x.remove());
    let h = ''; for (let r = 0; r < n; r++) h += linhaHtml(L.g, L.pref, v, L.anx, r, n);
    box.querySelector('[data-ptladd]').insertAdjacentHTML('beforebegin', h);
    box.querySelectorAll('[data-anx]').forEach(b => desenharAnexo(b, L.anx)); // imagem da linha (1.12.08.012)
  }
  function ligarListas(root) {
    root.addEventListener('click', ev => {
      const add = ev.target.closest && ev.target.closest('[data-ptladd]'), rm = !add && ev.target.closest && ev.target.closest('[data-ptlrm]');
      if (!add && !rm) return;
      const box = (add || rm).closest('[data-lista]'), L = box && LISTAS.get(box.dataset.lista); if (!L) return;
      const n = box.querySelectorAll('.ptlrow').length, v = valoresLista(box);
      if (add) {
        redesenharLista(box, v, n + 1);
        const nova = box.querySelectorAll('.ptlrow')[n], f = nova && nova.querySelector('input,select,textarea'); if (f) f.focus();
      } else {
        const r = +rm.closest('.ptlrow').dataset.lr, w = {};
        // as linhas de baixo sobem uma posição
        for (let i = 0, j = 0; i < n; i++) { if (i === r) continue; L.g.deps.forEach(c => { w[L.pref + kLin(c.k, j)] = v[L.pref + kLin(c.k, i)] ?? ''; }); j++; }
        // imagens da linha (anexo naLinha): os arquivos de cada linha sobem junto; a última posição fica sem
        L.g.deps.filter(c => c.tipo === 'anexo' || c.tipo === 'arquivo').forEach(c => { const A = L.anx, ks = []; for (let i = 0; i < n; i++) ks.push(L.pref + kLin(c.k, i)); const sts = ks.map(k => A[k]); sts.splice(r, 1); ks.forEach((k, i) => { if (i < n - 1) A[k] = sts[i] || { salvos: [], novos: [], senha: '', label: c.label, accept: c.accept || '' }; else delete A[k]; }); });
        redesenharLista(box, w, n - 1);
        // a última posição deixou de existir: não volta ao redesenhar a tela
        if (C && C.v && root.closest && root.closest('#ptDlg')) L.g.deps.forEach(c => { delete C.v[L.pref + kLin(c.k, n - 1)]; });
        const ad = box.querySelector('[data-ptladd]'); if (ad) ad.focus();
      }
      sincronizar(root); box.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  // Seção: Sim/Não que "abre" mostra os campos seguintes só com Sim
  // topoK: chaves das perguntas do setor que ficam no quadro do topo do item (não são desenhadas de novo aqui)
  function camposHtml(campos, pref, v, anx, topoK) {
    let dep = null, depC = null; const G = gruposLista(campos);
    // 1.12.95: o quadro do termo PIX entra logo depois do último campo do grupo do Sim / Não (TEF Fixo ou GPOS), em linha inteira
    // 1.12.10.003: "seTem" (ex.: Vai ter TEF / PIX?): o campo só aparece com Sim nessa pergunta, por cima das outras regras
    const tem = (c, h) => c && c.seTem ? `<div class="ptdw" data-dep="${esc(pref + c.seTem)}">${h}</div>` : h;
    const fecha = () => { const t = depC ? tem(depC, termoPainel(depC, pref)) : ''; depC = null; return t; };
    return campos.map((c, i) => {
      const gl = G.dep.get(c.k);
      if (gl) { if (gl.deps[0] !== c) return ''; let h = listaHtml(gl, pref, v, anx); if (dep) h = `<div class="ptdw" data-dep="${esc(dep)}">${h}</div>`; return tem(gl.deps[0], h); }
      if (topoK && topoK.has(c.k)) { const ab = c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0) && i < campos.length - 1; let a = ''; if (c.solto || ab) { dep = null; a = fecha(); } if (ab) { dep = pref + c.k; depC = c; } return a; }
      let h = campoHtml(c, pref + c.k, v, anx);
      if (c.tipo === 'simnao' && c.abre && i > 0) h = h.replace('class="ptf', 'class="ptf ptnova');
      if (c.naoBranca) h = `<div class="ptdw" data-naobranca="${esc(pref + c.naoBranca)}">${h}</div>`;
      if (c.seSim && c.seSim.length) h = `<div class="ptdw" data-depou="${esc([].concat(c.seSim).map(k => pref + k).join('|'))}">${h}</div>`;
      if (c.seNao && c.seNao.length) h = `<div class="ptdw" data-depnao="${esc([].concat(c.seNao).map(k => pref + k).join('|'))}">${h}</div>`; // 1.12.38: só com Não em uma delas
      if (c.bandTit) h = `<p class="ptbtit full">Perguntas da bandeira ${esc(c.bandTit)}</p>` + h;
      if (c.seOpcao) h = `<div class="ptdw" data-cond="${esc(pref + c.seOpcao[0])}" data-op="${esc([].concat(c.seOpcao[1]).join('||'))}">${h}</div>`; // 1.12.89: uma opção ou uma lista (separadas por ||)
      // Cada Sim/Não que abre começa um grupo próprio: não fica dentro do grupo anterior (TEF Fixo x PDV Móvel x Cartões Frota são independentes)
      const abre = c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0) && i < campos.length - 1;
      let antes = '';
      if (c.solto || abre) { dep = null; antes = fecha(); }
      if (dep) h = `<div class="ptdw" data-dep="${esc(dep)}">${h}</div>`;
      if (abre) { dep = pref + c.k; depC = c; }
      return antes + tem(c, h);
    }).join('') + fecha();
  }
  function sincronizar(root) {
    const valorDe = k => { const el = root.querySelector(`[data-pk="${CSS.escape(k)}"]`); if (!el) return ''; if (el.dataset.seg) return el.querySelector('[aria-pressed=true]')?.dataset.v || ''; return el.value; };
    root.querySelectorAll('[data-dep]').forEach(w => { w.hidden = valorDe(w.dataset.dep) !== 'Sim'; });
    root.querySelectorAll('[data-naobranca]').forEach(w => { w.hidden = ehBranca(valorDe(w.dataset.naobranca)); });
    root.querySelectorAll('[data-depou]').forEach(w => { w.hidden = !w.dataset.depou.split('|').some(k => valorDe(k) === 'Sim'); }); // Sim em qualquer uma
    root.querySelectorAll('[data-depnao]').forEach(w => { w.hidden = !w.dataset.depnao.split('|').some(k => valorDe(k) === 'Não'); }); // Não em qualquer uma
    root.querySelectorAll('[data-cond]').forEach(w => { w.hidden = !w.dataset.op.split('||').includes(valorDe(w.dataset.cond)); });
    root.querySelectorAll('[data-det]').forEach(w => { w.hidden = !valorDe(w.dataset.det); });
    root.querySelectorAll('[data-outro]').forEach(o => { o.hidden = !ehOutro(valorDe(o.dataset.outro)); });
    root.querySelectorAll('button[data-manual]').forEach(b => { b.hidden = !manualDe(valorDe(b.dataset.manual)); });
    // 1.12.10.006: item com a pergunta do setor no topo: bloco que ficou sem nenhum campo à mostra (ex.: TEF com Não) some inteiro
    root.querySelectorAll('.ptsetq').forEach(q => { const pn = q.parentElement; if (pn) pn.querySelectorAll('.ptsec').forEach(sec => { const g = sec.querySelector(':scope > .ptgrid'); if (g) sec.classList.toggle('ptvazio', g.hidden || ![...g.children].some(ch => !ch.hidden && !ch.classList.contains('ptbtns'))); }); });
    // 1.12.10.051: filial sem nenhum bloco à mostra (pergunta do setor sem resposta ou com Não): aviso logo abaixo da barra de filiais, no lugar da tela vazia
    // 1.12.10.054: filial com Não sai da barra de filiais e não tem bloco nenhum; com uma filial só à mostra a barra some e o bloco dela aparece direto
    const pnsFil = new Set([...root.querySelectorAll('.ptfnada')].map(n => n.parentElement).filter(Boolean));
    pnsFil.forEach(pn => {
      const q = pn.querySelector(':scope > .ptsetq'); if (!q) return;
      const notas = [...pn.querySelectorAll(':scope > .ptfnada')], bar = pn.querySelector(':scope > .ptfilbar'), nao = {};
      notas.forEach(n => { nao[n.dataset.ptfp] = valorDe(n.dataset.ptfk) === 'Não'; });
      pn.querySelectorAll('.ptsec[data-ptfp]').forEach(sec => sec.classList.toggle('ptfnao', !!nao[sec.dataset.ptfp]));
      const vis = notas.filter(n => !nao[n.dataset.ptfp]);
      if (bar) { bar.querySelectorAll('[data-ptfi]').forEach(b => { b.hidden = !!nao[b.dataset.ptfi]; }); bar.hidden = vis.length < 2; }
      const at = bar && bar.querySelector('[aria-selected=true]');
      if (at && nao[at.dataset.ptfi] && vis.length && typeof filial === 'function') filial(+vis[0].dataset.ptfp);
      const setor = (q.querySelector('p > b') || {}).textContent || 'este setor', perg = (q.querySelector('.ptsetqt > span') || {}).textContent || '';
      notas.forEach(n => { const fp = n.dataset.ptfp, cod = n.dataset.ptfcod;
        if (nao[fp]) { const todas = !vis.length; n.classList.toggle('ptcheio', !todas); if (todas) n.innerHTML = notas.length > 1 ? `Nenhuma filial com ${esc(setor)} (todas responderam Não).` : `Sem ${esc(setor)} (respondido Não).`; return; }
        const cheio = [...pn.querySelectorAll(`.ptsec[data-ptfp="${fp}"]`)].some(sec => !sec.classList.contains('ptvazio')); n.classList.toggle('ptcheio', cheio); if (cheio) return;
        n.innerHTML = `Responda <b>${esc(perg)}</b> da <b>${esc(cod)}</b> acima para abrir as perguntas desta filial.`; });
    });
  }
  // Só os blocos condicionais contam como ocultos (painéis e abas fechados continuam valendo)
  const oculto = (el, root) => { for (let x = el; x && x !== root; x = x.parentElement) if ((x.classList && x.classList.contains('ptfnao')) || (x.hidden && x.dataset && (x.dataset.dep !== undefined || x.dataset.depou !== undefined || x.dataset.depnao !== undefined || x.dataset.naobranca !== undefined || x.dataset.cond !== undefined || x.dataset.det !== undefined || x.dataset.outro !== undefined || x.classList.contains('ptpfx')))) return true; return false; };
  function lerCampo(root, c, key) {
    const el = root.querySelector(`[data-pk="${CSS.escape(key)}"]`); if (!el || oculto(el, root)) return '';
    if (el.dataset.seg) return el.querySelector('[aria-pressed=true]')?.dataset.v || '';
    let v = String(el.value || '').trim();
    const o = root.querySelector(`[data-outro="${CSS.escape(key)}"]`); if (o && !o.hidden && v && o.value.trim()) v += ': ' + o.value.trim();
    return v;
  }
  // Lê uma lista de campos: devolve valores {chave: valor}, campos {rótulo: valor} e o primeiro obrigatório vazio
  let SILENCIO = false; // conferência silenciosa (habilitar o salvar final) não marca os campos
  function lerCampos(root, campos, pref, anx, rotulo) {
    const valores = {}, legiveis = {}, anxLin = []; let falta = null;
    const marca = (el, ruim) => { if (el && !SILENCIO) el.classList.toggle('erro', !!ruim); };
    const um = c => {
      const key = pref + c.k, lab = rotulo ? rotulo(c.label) : c.label;
      if (c.tipo === 'anexo' || c.tipo === 'arquivo') {
        const box = root.querySelector(`[data-anx="${CSS.escape(key)}"]`); if (!box || oculto(box, root)) return;
        const st = anx[key] || { salvos: [], novos: [] }, n = st.salvos.length + st.novos.length;
        marca(box.querySelector('.bt'), c.req && !n); if (c.req && !n) falta = falta || box.querySelector('.bt');
        if (n) { valores[key] = st.salvos; legiveis[lab] = st.salvos.map(a => a.nome).concat(st.novos.map(f => f.name)).join('\n'); }
        const pfx = box.querySelector('[data-pfx]'); if (pfx && !oculto(pfx, root) && pfx.value.trim()) { valores[key + '__senha'] = pfx.value.trim(); legiveis[lab + ' - Senha do certificado'] = pfx.value.trim(); }
        return;
      }
      let val = lerCampo(root, c, key); if (val && typeof val === 'string' && /^crc\b/i.test(String(c.label || '').trim()) && !ehContabCentral(val)) val = val.toUpperCase();
      const el = root.querySelector(`[data-pk="${CSS.escape(key)}"]`);
      // 1.12.11.008: nome de pessoa com @ ou ponto (ex.: Nome do contato = financeiro@rapadura.com) conta como pendente, com aviso próprio
      const emNome = !!el && nomeComEmail(c, val); if (el) el.toggleAttribute('data-ptemail', emNome);
      if (el && !oculto(el, root)) { const ruim = (c.req && !val) || emNome; marca(el, ruim); if (ruim) falta = falta || el; }
      if (val) { valores[key] = val; legiveis[lab] = c.tipo === 'data' ? fmtD(val) : val; }
      if (c.tipo === 'multicond' && val) ((c.cond || {})[val] || []).filter(x => x.tipo !== 'filiais').forEach(um);
      if (c.tipo === 'opcoes' && val) { const d = lerCampo(root, { tipo: 'textolongo' }, key + '__det'); if (d) { valores[key + '__det'] = d; legiveis[lab + ' - ' + c.detalhe] = d; } }
    };
    const G = gruposLista(campos);
    campos.filter(c => !G.dep.has(c.k)).forEach(um);
    // Listas: cada linha da tela é lida e gravada em ordem (linhas vazias ficam de fora). Nos campos legíveis vira uma linha
    // por item, ex.: "PDV Móvel - Adquirente": "5 × Cielo\n3 × Rede"
    G.gs.forEach(g => {
      const box = root.querySelector(`[data-lista="${CSS.escape(pref + g.sn.k)}"]`); if (!box || oculto(box, root)) return;
      const n = box.querySelectorAll('.ptlrow').length, linhas = []; let j = 0;
      for (let r = 0; r < n; r++) {
        // imagem da linha (anexo naLinha, ex.: Cartões Frota): conta como preenchida e vai para a mesma posição da linha gravada
        const ehA = c => c.tipo === 'anexo' || c.tipo === 'arquivo', stL = c => anx[pref + kLin(c.k, r)], nA = c => { const st = stL(c); return st ? st.salvos.length + st.novos.length : 0; };
        const vals = g.deps.map(c => ehA(c) ? '' : lerCampo(root, c, pref + kLin(c.k, r))), vazia = r > 0 && !vals.some(Boolean) && !g.deps.some(c => ehA(c) && nA(c)); // linha extra em branco não conta
        g.deps.forEach((c, x) => { if (ehA(c)) return; const el = root.querySelector(`[data-pk="${CSS.escape(pref + kLin(c.k, r))}"]`); if (!el) return; const ruim = !vazia && c.req && !vals[x]; marca(el, ruim); if (ruim) falta = falta || el; });
        if (vazia) continue;
        g.deps.forEach((c, x) => { if (vals[x]) valores[pref + kLin(c.k, j)] = vals[x]; });
        g.deps.forEach(c => { if (!ehA(c) || !nA(c)) return; const st = stL(c), k = pref + kLin(c.k, j); if (j !== r) anx[k] = st; valores[k] = st.salvos; anxLin.push({ key: k, st, label: g.sn.label + ' - ' + c.label + ' ' + (j + 1) }); });
        const q = g.deps.map((c, x) => ehQtd(c) && vals[x] ? vals[x] + ' ×' : '').filter(Boolean), t = g.deps.map((c, x) => !ehQtd(c) && vals[x] ? (c.tipo === 'data' ? fmtD(vals[x]) : vals[x]) : '').filter(Boolean);
        const lin = q.concat(t.join(' · ')).filter(Boolean).join(' '); if (lin) linhas.push(lin); j++;
      }
      const naoQ = g.deps.filter(c => !ehQtd(c)).map(c => c.label), lab = g.sn.label + ' - ' + (naoQ.join(' / ') || g.deps[0].label);
      if (linhas.length) legiveis[rotulo ? rotulo(lab) : lab] = linhas.join('\n');
    });
    // Posto é bandeirado? = Não: a bandeira já fica gravada como Branca (o "Qual bandeira" some da tela nesse caso)
    const sn = campos.find(c => c.tipo === 'simnao' && /bandeirad/i.test(c.label || '')), qual = campos.find(c => (c.tipo === 'opcoes' || c.tipo === 'multicond') && /bandeir/i.test(c.label || '') && !/bandeirad/i.test(c.label || ''));
    if (sn && qual && valores[pref + sn.k] === 'Não') { const b = opBandeira(qual, 'Bandeira Branca'); valores[pref + qual.k] = b; legiveis[rotulo ? rotulo(qual.label) : qual.label] = b; }
    return { valores, legiveis, falta, anxLin };
  }
  // Conta preenchidos e obrigatórios de uma lista de campos, para o marcador do menu
  function contar(campos, pref, v) {
    let ok = 0, tot = 0, algum = 0, vis = 0; // algum: campos visíveis respondidos (obrigatórios ou não); vis: campos à mostra
    // Mesma regra da tela: campo que depende de um Sim/Não só conta quando a resposta é Sim (e o de "Outros" só quando escolheu Outros)
    let dep = null;
    campos.forEach((c, i) => {
      const abre = c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0) && i < campos.length - 1;
      if (c.solto || abre) dep = null;
      const oculto = (c.seTem && v[pref + c.seTem] !== 'Sim') || (dep && v[pref + dep] !== 'Sim') || (c.seSim && c.seSim.length && ![].concat(c.seSim).some(k => v[pref + k] === 'Sim')) || (c.seNao && c.seNao.length && ![].concat(c.seNao).some(k => v[pref + k] === 'Não')) || (c.naoBranca && ehBranca(v[pref + c.naoBranca])) || (c.seOpcao && ![].concat(c.seOpcao[1]).includes(String(v[pref + c.seOpcao[0]] || '').split(':')[0].trim()));
      if (abre) dep = c.k;
      if (oculto) return; if (c.tipo !== 'titulo' && c.tipo !== 'nota') vis++; const x = v[pref + c.k], tem = Array.isArray(x) ? x.length : String(x || '').trim(); if (tem) algum++;
      if (!c.req) return; tot++; if (tem) ok++;
    });
    // 1.12.08.013: nenhum campo à mostra (ex.: Contato Cliente: Conciliação de Cartões com Não) = nada a pedir, conta como completo
    return { ok, tot, algum, vis };
  }
  // Anexos: lista, remover, um certificado por campo e senha conferida no aparelho
  let forgeP = null;
  const carregarForge = () => forgeP || (forgeP = new Promise((ok, err) => { if (window.forge) return ok(window.forge); const sc = document.createElement('script'); sc.src = 'lib/forge.min.js'; sc.onload = () => ok(window.forge); sc.onerror = () => { forgeP = null; err(new Error('forge')); }; document.head.appendChild(sc); }));
  async function conferirPfx(file, senha) {
    const forge = await carregarForge(), buf = new Uint8Array(await file.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    try { const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bin), false, senha); const c = ((p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag]) || []).map(b => b.cert).filter(Boolean)[0]; return { ok: true, cn: c ? ((c.subject.getField('CN') || {}).value || '') : '', ate: c ? c.validity.notAfter : null }; }
    catch (e) { return { ok: false }; }
  }
  const ehPfx = n => /\.(pfx|p12)$/i.test(n || '');
  // CNPJ do certificado x CNPJ da filial: igual = ok; mesma empresa (raiz de 8 dígitos) = aviso; outra empresa = erro (bloqueia o salvar final)
  function cnpjCert(k, r, st, ccn) {
    st.cnpjRes = null; const ui = (cls, txt) => { if (ccn) { ccn.className = 'cst ccnpj' + (cls ? ' ' + cls : ''); ccn.textContent = txt; } }; ui('', '');
    if (!r || !r.ok || !C || !C.pre) return;
    const cc = (String(r.cn || '').match(/(\d{14})/) || [])[1]; if (!cc) return;
    const m = String(k).match(/^f(\d+)__/), fil = m ? C.pre.filiais[+m[1]] : C.pre.filiais[0], cf = dig((fil && fil.cnpj) || C.p.cnpj || ''), cod = (fil && fil.cod) || 'cliente';
    if (cf.length !== 14) { ui('venc', '⚠ Informe o CNPJ da ' + cod + ' para conferir com o certificado (' + fmtCnpj(cc) + ').'); return; }
    if (cc === cf) { st.cnpjRes = 'ok'; ui('ok', '✓ CNPJ do certificado confere com a ' + cod + ' (' + fmtCnpj(cc) + ')'); return; }
    if (cc.slice(0, 8) === cf.slice(0, 8)) { st.cnpjRes = 'base'; ui('alerta', '✗ O CNPJ do certificado (' + fmtCnpj(cc) + ') não é o da ' + cod + ' (' + fmtCnpj(cf) + '). É de outra unidade da mesma empresa.'); return; }
    st.cnpjRes = 'dif'; st.cnpjTxt = 'O CNPJ do certificado (' + fmtCnpj(cc) + ') não é o da ' + cod + ' (' + fmtCnpj(cf) + ').'; ui('alerta', '✗ O CNPJ do certificado (' + fmtCnpj(cc) + ') não corresponde ao CNPJ da ' + cod + ' (' + fmtCnpj(cf) + ').');
  }
  // Certificado do campo: o novo escolhido agora ou, sem ele, o que já está salvo (inclusive o que veio do Pré-Contrato)
  const pfxDoCampo = st => (st && (st.novos.find(f => ehPfx(f.name)) || st.salvos.find(a => ehPfx(a.nome)))) || null;
  // Confere o certificado do campo com a senha digitada: { ok: true/false/null, cn, ate, venc }
  // ok null = sem certificado ou senha, ou não deu para conferir agora (sem rede). Guarda o resultado por arquivo + senha.
  function checarCert(st) {
    const arq = pfxDoCampo(st), senha = String((st && st.senha) || '');
    if (!arq || !senha) return Promise.resolve({ ok: null });
    const id = arq.id || arq;
    if (st._ck && st._ck.id === id && st._ck.senha === senha) return st._ck.prom;
    const prom = (async () => { try {
      const f = arq instanceof Blob ? arq : (arq.id ? ((await miniSalva(arq.id, arq.orig || arq.nome)) || {}).blob : null); if (!f) return { ok: null };
      const r = await conferirPfx(f, senha); return { ...r, venc: !!(r.ok && r.ate && r.ate < new Date()) };
    } catch (e) { return { ok: null }; } })();
    st._ck = { id, senha, prom }; prom.then(r => { if (r.ok === null && st._ck && st._ck.prom === prom) st._ck = null; }); // falha não fica guardada
    return prom;
  }
  function aplicarCert(k, st, r, ccn) { st.pfxOk = r.ok; st.pfxVenc = !!r.venc; st.pfxAte = r.ate || null; cnpjCert(k, r, st, ccn); }
  // Tipo de imagem pelo tipo gravado ou, se ele vier vazio/genérico, pela extensão do nome (como o logo do card)
  const tipoImg = (tipo, nome) => { if (/^image\//.test(tipo || '') || /pdf/i.test(tipo || '')) return tipo; const ext = ((String(nome || '').match(/\.(\w+)$/) || [])[1] || '').toLowerCase(); return ext === 'pdf' ? 'application/pdf' : /^jpe?g|jfif$/.test(ext) ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : ext ? 'image/' + ext : 'image/png'; };
  // Miniatura recortada: tira as bordas brancas ou transparentes (como o logo do card), para o desenho ocupar o quadro
  function recortarMini(src) {
    return new Promise(ok => { const i = new Image(); i.onload = () => { try {
      const W = i.naturalWidth, H = i.naturalHeight; if (!W || !H) return ok(src);
      const s0 = Math.min(1, 400 / Math.max(W, H)), w0 = Math.max(1, Math.round(W * s0)), h0 = Math.max(1, Math.round(H * s0));
      const t = document.createElement('canvas'); t.width = w0; t.height = h0; const g = t.getContext('2d'); g.drawImage(i, 0, 0, w0, h0);
      const px = g.getImageData(0, 0, w0, h0).data; let x0 = w0, y0 = h0, x1 = -1, y1 = -1;
      for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) { const k = (y * w0 + x) * 4; if (px[k + 3] > 16 && (px[k] < 235 || px[k + 1] < 235 || px[k + 2] < 235)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 < 0) return ok(src);
      const m = 2; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w0 - 1, x1 + m); y1 = Math.min(h0 - 1, y1 + m);
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, z = Math.min(1, 160 / Math.max(cw, ch)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(cw * z)); c.height = Math.max(1, Math.round(ch * z)); c.getContext('2d').drawImage(t, x0, y0, cw, ch, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/png'));
    } catch (e) { ok(src); } }; i.onerror = () => ok(src); i.src = src; });
  }
  // Miniatura de anexo já salvo: { img: data URL para a miniatura (igual ao logo do card), abrir: blob URL para ver em outra aba }
  const MINIS = new Map();
  function miniSalva(id, nome) {
    if (MINIS.has(id)) return MINIS.get(id);
    const pr = (async () => { try { if (!C || !C.F) return null; const { F, db } = C, R = raizC(); const meta = (await F.getDoc(F.doc(db, ...R, 'anexos', id))).data() || {}; if ((meta.tamanho || 0) > 4 * 1024 * 1024) return null;
      const ps = await F.getDocs(F.collection(db, ...R, 'anexos', id, 'partes')); const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('').replace(/\s/g, ''); if (!b64) return null;
      const tipo = tipoImg(meta.tipo, meta.orig || meta.nome || nome);
      const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { img: `data:${tipo};base64,${b64}`, abrir: URL.createObjectURL(new Blob([u8], { type: tipo })), blob: new Blob([u8], { type: tipo }) }; } catch (e) { return null; } })();
    // falha (sem rede, sem permissão) não fica guardada: tenta de novo no próximo desenho
    pr.then(r => { if (!r) MINIS.delete(id); });
    MINIS.set(id, pr); return pr;
  }
  // Miniatura da 1ª página de PDF (ex.: logo enviado em PDF), com o leitor de PDF carregado só quando precisa
  let csProm = null;
  const carregaCS = () => window.ContratoSocial ? Promise.resolve(window.ContratoSocial) : (csProm = csProm || new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'contrato-social.js'; sc.onload = () => ok(window.ContratoSocial); sc.onerror = () => { csProm = null; err(new Error('pdf')); }; document.head.appendChild(sc); }));
  const MINIPDF = new Map();
  function miniPdf(chave, blob) {
    if (MINIPDF.has(chave)) return MINIPDF.get(chave);
    const pr = carregaCS().then(cs => cs.miniatura(blob, 160)).then(r => r.url).catch(() => ''); MINIPDF.set(chave, pr); return pr;
  }
  function desenharAnexo(box, anx) {
    const k = box.dataset.anx, st = anx[k]; if (!st) return;
    const kb = n => Math.max(1, Math.round((n || 0) / 1024)) + ' KB';
    const ehImg = (tipo, nome) => /^image\//.test(tipo || '') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(nome || '');
    const ehPdfA = (tipo, nome) => /pdf/i.test(tipo || '') || /\.pdf$/i.test(nome || '');
    const mini = (ehI, attr) => ehI ? `<img class="mini" alt="" ${attr}>` : '📄';
    const temMini = (tipo, nome) => ehImg(tipo, nome) || ehPdfA(tipo, nome);
    box.querySelector('.lista').innerHTML = st.salvos.map((a, i) => `<span class="it${temMini(a.tipo, a.orig || a.nome) ? ' comimg' : ''}">${mini(temMini(a.tipo, a.orig || a.nome), `data-miniid="${esc(a.id || '')}"${ehPdfA(a.tipo, a.orig || a.nome) ? ' data-pdf="1"' : ''}`)} ${esc(a.nome)} <small>${kb(a.tamanho)}</small><button type="button" data-anxrm="s${i}" aria-label="Remover ${esc(a.nome)}">×</button></span>`).join('') + st.novos.map((f, i) => `<span class="it${temMini(f.type, f.name) ? ' comimg' : ''}">${mini(temMini(f.type, f.name), `data-mininovo="${i}"${ehPdfA(f.type, f.name) ? ' data-pdf="1"' : ''}`)} ${esc(f.name)} <small>${kb(f.size)} · novo</small><button type="button" data-anxrm="n${i}" aria-label="Remover ${esc(f.name)}">×</button></span>`).join('') || '<span class="ptnote">Nenhum arquivo.</span>';
    // Miniatura das imagens: as novas vêm do aparelho; as já salvas são lidas do banco (uma vez)
    // Imagem que não abre (arquivo corrompido ou formato que o navegador não mostra) vira o ícone, nunca um quadro vazio
    const icone = im => { if (im.isConnected) im.replaceWith('📄'); };
    box.querySelectorAll('img.mini').forEach(im => { im.onerror = () => icone(im); });
    box.querySelectorAll('img[data-mininovo]').forEach(im => { const f = st.novos[+im.dataset.mininovo]; if (!f) return; const b = /^image\//.test(f.type) ? f : new Blob([f], { type: tipoImg(f.type, f.name) }), u = URL.createObjectURL(b); im.onclick = () => window.open(u, '_blank'); if (!im.dataset.pdf) { recortarMini(u).then(m => { im.src = m; }); return; } miniPdf(f, f).then(m => { if (m) im.src = m; else icone(im); }); });
    box.querySelectorAll('img[data-miniid]').forEach(im => { const id = im.dataset.miniid; if (!id) { icone(im); return; } const a = st.salvos.find(x => x.id === id) || {}; miniSalva(id, a.orig || a.nome).then(async r => { if (!r) { icone(im); return; } im.onclick = () => window.open(r.abrir, '_blank'); if (!im.dataset.pdf) { im.src = await recortarMini(r.img); return; } const m = await miniPdf(id, r.blob); if (m) im.src = m; else icone(im); }); });
    const temPfx = st.salvos.some(a => ehPfx(a.nome)) || st.novos.some(f => ehPfx(f.name)), l = box.querySelector('.ptpfx'); l.hidden = !temPfx;
    // Confere o certificado novo e também o já salvo (antes só o novo era conferido, e um salvo inválido passava)
    const arqPfx = pfxDoCampo(st), inp = l.querySelector('input'), cst = l.querySelector('.cst:not(.ccnpj)'), ccn = l.querySelector('.ccnpj');
    const conf = async () => { if (!arqPfx || !inp.value) { cst.textContent = arqPfx && !inp.value ? 'Informe a senha deste certificado.' : ''; cst.className = 'cst'; aplicarCert(k, st, { ok: null }, ccn); return; } cst.textContent = 'Conferindo…'; cst.className = 'cst'; const v = inp.value; const r = await checarCert(st); if (inp.value !== v) return; aplicarCert(k, st, r, ccn); const venc = r.venc; cst.className = 'cst' + (venc ? ' venc' : r.ok ? ' ok' : r.ok === false ? ' bad' : ''); cst.textContent = r.ok ? (venc ? '⚠ Senha confere, mas o certificado está VENCIDO desde ' + r.ate.toLocaleDateString('pt-BR') + (r.cn ? ' · ' + r.cn : '') : '✓ Senha confere' + (r.cn ? ' · ' + r.cn : '') + (r.ate ? ' · válido até ' + r.ate.toLocaleDateString('pt-BR') : '')) : r.ok === false ? '✗ A senha não confere com este certificado.' : 'Não foi possível conferir agora.'; };
    inp.oninput = () => { st.senha = inp.value; clearTimeout(inp._t); inp._t = setTimeout(conf, 350); };
    conf();
  }
  function ligarAnexos(root, anx, aviso) {
    root.querySelectorAll('[data-anx]').forEach(b => desenharAnexo(b, anx));
    if (root._anxLigado) return; root._anxLigado = true;
    root.addEventListener('change', ev => {
      const inp = ev.target.closest('[data-anxin]'); if (!inp) return; const k = inp.dataset.anxin, st = anx[k]; let fs = [...inp.files]; inp.value = '';
      const grandes = fs.filter(f => f.size > 10485760); fs = fs.filter(f => f.size <= 10485760);
      const exts = String(st.accept || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean), recus = exts.length ? fs.filter(f => !exts.some(e => f.name.toLowerCase().endsWith(e))) : []; fs = fs.filter(f => !recus.includes(f));
      const certs = fs.filter(f => ehPfx(f.name)); const msgs = grandes.length ? ['Arquivos acima de 10 MB não são aceitos: ' + grandes.map(f => f.name).join(', ') + '.'] : []; if (recus.length) msgs.push('Aqui só entram arquivos ' + exts.join(', ') + ': ' + recus.map(f => f.name).join(', ') + ' ficou de fora.');
      if (certs.length) { const novo = certs[certs.length - 1]; const tinha = st.salvos.some(a => ehPfx(a.nome)) || st.novos.some(f => ehPfx(f.name)); fs = fs.filter(f => !ehPfx(f.name) || f === novo); st.salvos = st.salvos.filter(a => !ehPfx(a.nome)); st.novos = st.novos.filter(f => !ehPfx(f.name)); if (tinha || certs.length > 1) msgs.push('Só um certificado digital por CNPJ: ficou o ' + novo.name + '.'); }
      st.novos = st.novos.concat(fs); if (aviso) aviso(msgs.join(' ')); desenharAnexo(inp.closest('[data-anx]'), anx);
    });
    root.addEventListener('click', ev => { const b = ev.target.closest('[data-anxrm]'); if (!b) return; const box = b.closest('[data-anx]'), st = anx[box.dataset.anx], i = +b.dataset.anxrm.slice(1); if (b.dataset.anxrm[0] === 's') st.salvos.splice(i, 1); else st.novos.splice(i, 1); desenharAnexo(box, anx); });
  }
  // 1.12.91: Tipo de chave PIX = CNPJ sugere o CNPJ do estabelecimento (da filial do campo) na Chave PIX, se ela estiver vazia
  function sugerirChaveCnpj(root, el) {
    if (!el || !el.matches || !el.matches('select[data-pk]') || el.value !== 'CNPJ' || !/tipo de chave/.test(rotuloDe(el)) || !C || !C.pre) return;
    const k = el.dataset.pk, m = k.match(/^f(\d+)__/), pref = m ? m[0] : '';
    const ins = [...root.querySelectorAll('input[data-pk]')], i0 = ins.findIndex(x => el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    const alvo = i0 < 0 ? null : ins.slice(i0).find(x => x.dataset.pk.startsWith(pref) && (pref || !/^f\d+__/.test(x.dataset.pk)) && /^chave( pix)?$/.test(rotuloDe(x)));
    if (!alvo || String(alvo.value || '').trim()) return;
    const fil = m ? C.pre.filiais[+m[1]] : C.pre.filiais[0], cn = fmtCnpj((fil && fil.cnpj) || C.v2.cnpj || C.p.cnpj || '');
    if (!cn) return;
    alvo.value = cn; alvo.dispatchEvent(new Event('input', { bubbles: true }));
    let n = alvo.parentElement.querySelector('.ptauto'); if (!n) { n = document.createElement('small'); n.className = 'ptauto'; alvo.after(n); }
    n.textContent = '✓ Sugerido: CNPJ do estabelecimento'; alvo.addEventListener('input', ev => { if (ev.isTrusted) n.remove(); }, { once: true });
  }
  // Segmentos (botões de escolha) e campos condicionais
  function ligarCampos(root) {
    if (root._segLigado) return; root._segLigado = true; ligarBancos(root); ligarCentrais(root); ligarListas(root);
    root.addEventListener('click', ev => { const b = ev.target.closest('[data-seg] > button'); if (!b) return; const g = b.parentElement; const ja = b.getAttribute('aria-pressed') === 'true'; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b && !(ja && g.dataset.limpa)))); g.classList.remove('erro'); sincronizar(root); g.dispatchEvent(new CustomEvent('pt-mudou', { bubbles: true })); });
    root.addEventListener('change', ev => {
      const bo = ev.target.closest && ev.target.closest('[data-bancooutro]');
      if (bo) { const box = bo.closest('.ptbanco'), inp = box.querySelector('input[data-pk]'); box.classList.toggle('outro', bo.checked); if (bo.checked) { fecharBancos(box); inp.placeholder = 'Digite o nome do banco'; inp.focus(); } else { inp.placeholder = 'Digite o nome ou o código do banco'; if (!(window.BANCOS_FEBRABAN || []).includes(inp.value.trim())) inp.value = ''; inp.focus(); abrirBancos(inp, false); } return; }
      sugerirChaveCnpj(root, ev.target); // 1.12.91
      sincronizar(root);
    });
    root.addEventListener('input', ev => { if (ev.target.classList) ev.target.classList.remove('erro', 'falta'); });
    // 1.12.11.008: ao sair de um campo de nome de pessoa com um e-mail, avisa embaixo do campo
    root.addEventListener('focusout', ev => { const el = ev.target; if (!el.matches || !el.matches('input[data-pk]') || !window.sgFaltaMarcar) return; if (nomeComEmail({ tipo: el.dataset.tipo, label: rotuloDe(el) }, el.value)) { el.classList.add('erro'); el.setAttribute('data-ptemail', ''); sgFaltaMarcar(el, { caixa: el.closest('.ptf'), msg: 'Nome de pessoa não pode ter @ nem ponto. Digite só o nome.' }); } });
    // CRC do contador: sempre em maiúsculo (ex.: mt-012345/o vira MT-012345/O ao sair do campo)
    root.addEventListener('focusout', ev => { const el = ev.target; if (!el.matches || !el.matches('input[data-pk]') || !/^crc\b/.test(rotuloDe(el)) || ehContabCentral(el.value)) return; const up = el.value.toUpperCase(); if (up !== el.value) { el.value = up; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } });
    // "Posto é bandeirado?" = Não: o "Qual bandeira" da mesma tela (que some) já fica em Branca
    root.addEventListener('click', ev => {
      const b = ev.target.closest('[data-seg] > button'); if (!b || b.dataset.v !== 'Não' || b.getAttribute('aria-pressed') !== 'true') return;
      const f = b.closest('.ptf'); if (!f || !/bandeirad/i.test(f.textContent || '')) return;
      const g = f.closest('.ptgrid'), sel = g && [...g.querySelectorAll('select[data-pk]')].find(x => { const l = x.closest('label'); return l && /bandeir/i.test(l.textContent || '') && !/bandeirad/i.test(l.textContent || ''); });
      const op = sel && [...sel.options].find(o => o.value && ehBranca(o.value)); if (!op || sel.value === op.value) return;
      sel.value = op.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  // Envia os anexos novos (mesmo formato dos anexos do Pré-Contrato), com o nome padrão F1_CNPJ_RAZÃO
  async function subirAnexos(F, db, pid, fila, aviso) {
    let n = 0;
    for (const u of fila) {
      n++; if (aviso) aviso(`Enviando anexo ${n} de ${fila.length}…`);
      const b64 = await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = err; r.readAsDataURL(u.f); });
      const R = raiz(pid), ref = F.doc(F.collection(db, ...R, 'anexos')), PART = 700000, partes = Math.max(1, Math.ceil(b64.length / PART));
      for (let i = 0; i < partes; i++) await F.setDoc(F.doc(db, ...R, 'anexos', ref.id, 'partes', String(i).padStart(3, '0')), { d: b64.slice(i * PART, (i + 1) * PART) });
      const meta = { nome: u.nome, orig: u.f.name, tipo: u.f.type || 'application/octet-stream', tamanho: u.f.size, campo: u.campo, partes, etapa: u.etapa || 4, em: F.serverTimestamp() };
      await F.setDoc(ref, meta); u.lista.push({ id: ref.id, nome: u.nome, orig: u.f.name, tipo: meta.tipo, tamanho: u.f.size });
    }
  }
  const limpaNome = x => String(x || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  const nomePadrao = (orig, senha, ctx) => { const m = String(orig).match(/^(.*?)(\.[^.]+)?$/), ext = m[2] || '', pfx = /^\.(pfx|p12)$/i.test(ext); return [ctx.cod, dig(ctx.cnpj), ctx.razao, pfx ? (limpaNome(senha) ? '(' + senha + ')' : '') : m[1]].map(limpaNome).filter(Boolean).join('_') + ext; };

  window.PtCampos = { resumoFin: p => resumoFinHtml(p), campoHtml, camposHtml, sincronizar, lerCampo, lerCampos, contar, ligarAnexos, ligarCampos, subirAnexos, nomePadrao, esc, fmtD, estilos };

  /* ---------- Campos do cabeçalho que substituem os antigos dos Parâmetros ---------- */
  // Campos que o cabeçalho fixo já cobre (tipo de start/base, datas, filiais) ficam fora das seções configuráveis
  const DUP = /tipo de start|modalidade|^\s*base\s*$|tipo de base|da[dt]a\s*(d[aoe]\s*)?(base|start)|in[ií]cio da implanta|nome do posto|nome da central|quantidade de filiais|^\s*inclus[aã]o|potencial/i;
  const ehDup = c => DUP.test(c.label || '') || !!String(c.filiaisOp || '').trim() || c.tipo === 'filiais' || (c.tipo === 'multicond' && Object.values(c.cond || {}).some(l => (l || []).some(x => x.tipo === 'filiais')));
  // Campos da bandeira (Posto é bandeirado, Qual bandeira, dados de integração) ficam na aba Base e posto
  const ehBand = c => /bandeir/i.test(c.label || '');
  const camposBand = () => ((C && C.cfg4 && C.cfg4.secoes) || []).flatMap(s => (s.campos || []).filter(c => c.show !== false && ehBand(c)));
  // Seções que ficam dentro da aba Base e posto (uma vez só, não por filial): Conversão de Dados
  const ehSecBase = s => /convers[aã]o/i.test(s.titulo || '');
  // Blocos da aba Base e posto vindos dos Parâmetros: Bandeira (pelos campos) e as seções acima
  const blocosBase = () => { const cfg = (C && C.cfg4 && C.cfg4.secoes) || [], b = [];
    cfg.filter(ehSecBase).forEach(s => { const cs = (s.campos || []).filter(c => c.show !== false && !ehDup(c)).flatMap(c => { const ou = c.tipo === 'opcoes' && /legado/i.test(c.label || '') && opsDe(c).find(ehOutro); return ou ? [c, { k: c.k + '__arq', label: 'Arquivos da base para conversão (.csv, .txt, Excel, .zip, .rar, .7z)', tipo: 'anexo', accept: ARQ_CONV, seOpcao: [c.k, ou], arqConv: true }] : [c]; }); if (cs.length) b.push({ titulo: String(s.titulo || '').replace(/:\s*$/, ''), campos: cs }); });
    return b; };
  // Seção de anexos (Certificado Digital, Logo da Filial) aparece dentro da aba Base e posto, por posto ou por filial
  const ehSecAnx = s => /anexo/i.test(s.titulo || '') || (s.campos || []).some(c => c.tipo === 'anexo' && /certificad|pfx|logo/i.test(c.label || ''));
  // Seções dos Parâmetros que ficam no grupo Validação do menu, logo abaixo de Implantação (hoje todas: TEF / PIX, Integração…)
  const ehSecVal = s => true;
  // Setor de Validação de uma seção (escolhido nos Parâmetros): 'proprio' (item próprio no menu), 'status', 'base' (Implantação)
  // ou o id/título de outra seção do Pré TASK. Sem escolha: Anexos em Implantação e o resto com item próprio.
  const normT = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function alvoSetor(v, ps, eu) {
    if (!v || v === 'proprio') return 'proprio';
    if (v === 'status' || v === 'base') return v;
    const j = ps.findIndex((x, k) => k !== eu && ((x.id && x.id === v) || normT(x.titulo) === normT(v) || (x.antes && normT(x.antes) === normT(v))));
    if (j < 0) return 'proprio';
    return alvoSetor(setorBruto(ps[j]), ps, j) === 'proprio' ? j : 'proprio'; // sem encadear: o destino precisa ter item próprio
  }
  const setorBruto = s => s.setor || (ehSecAnx(s) ? 'base' : 'proprio');
  const setorSec = (ps, i) => alvoSetor(setorBruto(ps[i]), ps, i);
  const injeta = (html, extra) => extra ? html.replace(/<\/section>\s*$/, extra + '</section>') : html;
  const ARQ_CONV = '.csv,.txt,.xls,.xlsx,.xlsm,.xlsb,.xltx,.ods,.zip,.rar,.7z';
  const camposBase = () => blocosBase().flatMap(x => x.campos);
  const secoesParam = cfg => integSetorTem(((cfg && cfg.secoes) || []).filter(s => !ehSecBase(s)).map(s => ({ ...s, campos: comPerguntasBand(cfg, (s.campos || []).filter(c => c.show !== false && !ehDup(c))) })).filter(s => s.campos.length));
  // 1.12.10.018: "Vai ter integração de terceiros?" vale para o item Integração inteiro (pedido do Diego). Com Não, todas as
  // perguntas do item (Posto é Bandeirado?, Qual bandeira, perguntas da bandeira, blocos que entram nele…) somem e não contam,
  // e o item fica completo; com Sim, voltam a ser exigidas. Mesma regra "seTem" do "Vai ter TEF / PIX?". Só nos blocos com o
  // mesmo jeito de preencher (por filial ou não) da pergunta, para a chave bater
  function integSetorTem(ps) {
    const ehQ = c => c.tipo === 'simnao' && /^\s*vai\s+ter\s+integra/i.test(c.label || '');
    const qi = ps.findIndex(s => s.campos.some(ehQ)); if (qi < 0) return ps;
    const q = ps[qi].campos.find(ehQ), dest = setorSec(ps, qi), item = dest === 'proprio' ? qi : dest;
    if (typeof item !== 'number') return ps;
    const mesmo = s => (s.porFilial === false) === (ps[qi].porFilial === false);
    return ps.map((s, k) => (k === item || setorSec(ps, k) === item) && mesmo(s) ? { ...s, campos: s.campos.map(c => c === q || c.seTem ? c : { ...c, seTem: q.k }) } : s);
  }
  // Perguntas por bandeira (Parâmetros Pré TASK, bloco Perguntas por bandeira): entram logo depois de "Qual bandeira" e só
  // aparecem quando a bandeira escolhida é a do grupo (ex.: Ipiranga: integra PISTA, AMPM, JETOIL…). Cada pergunta tem chave
  // própria, então a resposta continua guardada mesmo se a bandeira mudar e voltar. "seSim": só aparece com Sim em outra pergunta (ou em qualquer uma de uma lista). Tipo "nota": aviso fixo, sem resposta.
  // Bandeira branca: "Dados para integração com a Bandeira" (e outro campo da bandeira depois de "Qual bandeira") some e não
  // é exigido, porque posto de bandeira branca não tem integração com bandeira
  const ehBranca = v => /branca|sem bandeira|livre/i.test(String(v || ''));
  function semDadosBranca(cs) {
    const i = cs.findIndex(c => (c.tipo === 'opcoes' || c.tipo === 'multicond') && ehBand(c) && !/bandeirad/i.test(c.label || ''));
    if (i < 0) return cs;
    return cs.map((c, j) => j > i && ehBand(c) && !/bandeirad/i.test(c.label || '') && c.tipo !== 'simnao' && !c.perguntaBand ? { ...c, naoBranca: cs[i].k } : c);
  }
  function comPerguntasBand(cfg, cs) {
    cs = semDadosBranca(cs);
    const gs = ((cfg && cfg.perguntasBandeira) || []).filter(g => String(g.bandeira || '').trim() && (g.campos || []).some(x => String(x.label || '').trim()));
    if (!gs.length) return cs;
    const i = cs.findIndex(c => (c.tipo === 'opcoes' || c.tipo === 'multicond') && ehBand(c) && !/bandeirad/i.test(c.label || ''));
    if (i < 0) return cs;
    const qual = cs[i], ops = qual.tipo === 'multicond' ? String(qual.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean) : opsDe(qual);
    const extra = gs.flatMap(g => {
      const op = opcaoBand(ops, g.bandeira), xs = g.campos.filter(x => x.k && String(x.label || '').trim()), ks = new Set(xs.map(x => x.k));
      return xs.map((x, j) => ({ k: x.k, label: String(x.label).trim(), tipo: x.tipo || 'simnao', req: !!x.req, ph: x.ph || '', abre: false, seOpcao: [qual.k, op], seSim: [].concat(x.seSim || []).filter(k => ks.has(k)), seNao: [].concat(x.seNao || []).filter(k => ks.has(k)), bandTit: j === 0 ? String(g.bandeira).trim() : '', perguntaBand: true }));
    });
    return cs.slice(0, i + 1).concat(extra, cs.slice(i + 1));
  }
  // Opção da lista "Qual bandeira" que corresponde ao nome do grupo (Ipiranga = "Ipiranga", "Bandeira Ipiranga", "IPIRANGA"…)
  function opcaoBand(ops, nome) {
    const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^bandeira\s+/, '').trim();
    const b = BANDS.find(x => x[0].test(nome)), canon = b ? b[4] : '';
    return ops.find(o => n(o) === n(nome)) || (canon && ops.find(o => !ehOutro(o) && BANDS.find(x => x[0].test(o)) === b)) || String(nome).trim();
  }
  const BANDS = [[/ipiranga/i, '#0a3d91', '#ffd400', '#ffd400', 'Ipiranga'], [/shell|ra[ií]zen/i, '#ffd500', '#dd1d21', '#dd1d21', 'Shell'], [/petrobras|^br\b|vibra/i, '#00843d', '#fdc82f', '#fff', 'Petrobras'], [/\bale\b|alesat/i, '#0b4ea2', '#e30613', '#fff', 'ALE'], [/total/i, '#ed0000', '#2a5caa', '#fff', 'TotalEnergies'], [/atem/i, '#004b8d', '#f7a600', '#fff', 'Atem'], [/rodoil/i, '#e30613', '#1d1d1b', '#fff', 'Rodoil'], [/larco/i, '#003f7d', '#e4002b', '#fff', 'Larco'], [/charrua/i, '#00539b', '#f6a800', '#fff', 'Charrua'], [/petronas/i, '#00a19c', '#d8e021', '#fff', 'Petronas'], [/idaza/i, '#1b3f8b', '#f39200', '#fff', 'Idaza'], [/branca|sem bandeira|livre/i, '#ffffff', '#c9c9d1', '#33333b', 'Bandeira branca']];
  // Logo oficial (arquivos em icons/bandeiras, do Wikimedia Commons) quando houver; senão o selo com as cores
  // A lista vem do cadastro "Logos das Bandeiras" (Parâmetros Pré TASK); sem cadastro publicado, usa a padrão
  const LOGOS_PADRAO = [{ nome: 'Petrobras', img: 'icons/bandeiras/petrobras.svg' }, { nome: 'Ipiranga', img: 'icons/bandeiras/ipiranga.svg' }, { nome: 'ALE', img: 'icons/bandeiras/ale.svg' }];
  let BAND_LOGOS = null;
  function logoBand(nome) {
    const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^bandeira\s+/, '').trim();
    const b = BANDS.find(x => x[0].test(nome)), canon = b ? b[4] : '';
    const it = (BAND_LOGOS || LOGOS_PADRAO).find(x => x.img && (n(x.nome) === n(nome) || (canon && n(x.nome) === n(canon))));
    return it ? `<span class="ptlogoband"><img src="${esc(it.img)}" alt="${esc(it.nome)}"></span>` : '';
  }
  function seloBand(nome) { const b = BANDS.find(x => x[0].test(nome)) || [null, '#4b4b57', '#8a8a99', '#fff', nome]; return `<span class="ptselo" style="background:${b[1]};color:${b[3]};--b2:${b[2]};${b[1] === '#ffffff' ? 'border:1px solid #d6d6de;' : ''}"><small>Posto</small>${esc(b[4] || nome)}</span>`; }
  // Posto simples: a bandeira informada pelo cliente no Pré-Contrato já entra no bloco Bandeira (só se ainda estiver vazio)
  function bandeiraDoE2() {
    if (!C || C.pre.tipoBase !== 'Simples') return false;
    let bE2 = ''; (C.cfg2.secoes || []).forEach(sc => (sc.campos || []).forEach(c => { if (/bandeira/i.test(c.label || '') && !/bandeirad/i.test(c.label || '') && C.v2[c.k]) bE2 = String(C.v2[c.k]).trim(); }));
    if (!bE2) return false;
    const cs = camposBand(), sn = cs.find(c => c.tipo === 'simnao'), qual = cs.find(c => c.tipo === 'opcoes' || c.tipo === 'multicond');
    const branca = /branca|sem bandeira|livre/i.test(bE2); let mudou = false;
    if (sn && !C.v[sn.k]) { C.v[sn.k] = branca ? 'Não' : 'Sim'; mudou = true; }
    if (qual && !C.v[qual.k]) { C.v[qual.k] = opBandeira(qual, bE2); mudou = true; }
    return mudou;
  }
  // Valor do campo "Qual bandeira" para um nome de bandeira: a opção da lista que corresponde, ou Outros: nome
  function opBandeira(qual, nome) {
    const ops = String(qual.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean), n = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^bandeira\s+/, '').replace(/^outr[oa]s?:\s*/, '').trim();
    const b = BANDS.find(x => x[0].test(nome)), canon = b ? b[4] : '';
    const alvo = n(nome), op = ops.find(o => n(o) === alvo) || (canon && ops.find(o => n(o) === n(canon))) || ops.find(o => n(o) && !ehOutro(o) && (alvo.includes(n(o)) || n(o).includes(alvo))), outra = ops.find(ehOutro);
    if (qual.tipo !== 'opcoes' && qual.tipo !== 'multicond') return canon || nome;
    return op || (outra ? outra + ': ' + (canon || nome).replace(/^outr[oa]s?:\s*/i, '') : canon || nome);
  }
  // Posto é bandeirado? e Qual bandeira vêm da base da ANP pelo CNPJ do posto (cada filial, na Central), só se vazios.
  // Com bandeira: Sim e a bandeira; bandeira branca: Não. CNPJ fora da ANP: fica como está.
  async function bandeiraDaAnp() {
    if (!window.anpPosto) return;
    const cs = camposBand(), sn = cs.find(c => c.tipo === 'simnao'), qual = cs.find(c => c.tipo === 'opcoes' || c.tipo === 'multicond') || cs.find(c => c.tipo === 'texto' && /^\s*(qual\s+(a\s+)?)?bandeira\b/i.test(c.label || ''));
    if (!sn) return;
    const fs = C.pre.filiais || [], central = C.pre.tipoBase === 'Central';
    const alvos = central ? fs.map((f, j) => ['f' + j + '__', f.cnpj]) : [['', [fs[0] && fs[0].cnpj, C.leadCnpj, C.p.cnpj].find(x => dig(x).length === 14)]];
    for (const [pf, cnpj] of alvos) {
      if (dig(cnpj).length !== 14 || C.v[pf + sn.k]) continue;
      let o = null; try { o = await window.anpPosto(cnpj); } catch (e) {}
      if (!C) return; if (!o || !o.bandeira) continue;
      const fonte = 'Base ANP · CNPJ ' + fmtCnpj(cnpj);
      if (o.bandeiraBranca) { C.v[pf + sn.k] = 'Não'; C.auto[pf + sn.k] = fonte + ' (bandeira branca)'; if (qual && !C.v[pf + qual.k] && qual.tipo !== 'texto') C.v[pf + qual.k] = opBandeira(qual, 'Bandeira Branca'); continue; }
      C.v[pf + sn.k] = 'Sim'; C.auto[pf + sn.k] = fonte;
      if (qual && !C.v[pf + qual.k]) { C.v[pf + qual.k] = opBandeira(qual, o.bandeira); C.auto[pf + qual.k] = fonte + ' · ' + o.bandeira; }
    }
  }
  // Conversão: o "Sistema atual" informado pelo cliente no Pré-Contrato entra no Sistema Legado (só se vazio)
  function legadoDoE2() {
    let sa = ''; (C.cfg2.secoes || []).forEach(sc => (sc.campos || []).forEach(c => { if (/sistema atual|substitu/i.test(c.label || '') && C.v2[c.k]) sa = String(C.v2[c.k]).trim(); }));
    if (!sa) return;
    const sec = ((C.cfg4 && C.cfg4.secoes) || []).find(ehSecBase); if (!sec) return;
    const cs = sec.campos || [], conv = cs.find(c => c.tipo === 'simnao'), leg = cs.find(c => /legado|sistema/i.test(c.label || '') && c.tipo !== 'simnao');
    if (!leg || C.v[leg.k]) return;
    if (conv && !C.v[conv.k]) C.v[conv.k] = 'Sim';
    const n = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
    const ops = String(leg.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean), parc = ops.filter(o => n(o) && !ehOutro(o) && (n(sa).includes(n(o)) || n(o).includes(n(sa)))), op = ops.find(o => n(o) === n(sa)) || (parc.length === 1 ? parc[0] : ''), outra = ops.find(ehOutro);
    C.v[leg.k] = leg.tipo === 'opcoes' ? (op || (outra ? outra + ': ' + sa : sa)) : sa;
  }
  // Informações complementares (complementar.html): as respostas também ficam em texto (campos "Dados bancários: …").
  // Preenche os campos do vendedor que ainda estão vazios: o Sim/Não de boletos pelo Argo e os dados bancários
  // (vale também para quem respondeu antes de esses campos estarem ligados aos Parâmetros)
  function complementarDoE2() {
    if (C.direto || !C.e2) return;
    const cs = C.e2.campos || {}, pega = re => { const k = Object.keys(cs).find(x => re.test(x)); return k ? String(cs[k] || '').trim() : ''; };
    const r = {
      boleto: pega(/^dados banc[aá]rios: vai gerar boletos/i), banco: pega(/^dados banc[aá]rios: banco$/i), ag: pega(/^dados banc[aá]rios: ag[eê]ncia$/i),
      conta: pega(/^dados banc[aá]rios: conta$/i), gerNome: pega(/^dados banc[aá]rios: nome do gerente$/i), gerFone: pega(/^dados banc[aá]rios: contato do gerente$/i)
    };
    if (!Object.values(r).some(Boolean)) return;
    const todos = []; secs2Comp().forEach(sc => sc.campos.forEach(c => { todos.push(c); if (c.tipo === 'multicond') Object.values(c.cond || {}).forEach(l => (l || []).forEach(x => todos.push(x))); }));
    const lb = c => String(c.label || '');
    const regras = [
      [r.boleto, c => /boleto/i.test(lb(c)) && /argo|sistema|gera|emit/i.test(lb(c)) && ['simnao', 'opcoes', 'multicond'].includes(c.tipo)],
      [r.banco, c => ehBanco(c) && c.tipo !== 'simnao'],
      [r.ag, c => /ag[eê]ncia/i.test(lb(c))],
      [r.conta, c => /\bconta\b/i.test(lb(c)) && !/contato|gerente/i.test(lb(c))],
      [r.gerNome, c => /gerente/i.test(lb(c)) && !/fone|telefone|whats|celular|e-?mail|contato/i.test(lb(c))],
      [r.gerFone, c => /gerente/i.test(lb(c)) && /fone|telefone|whats|celular|contato/i.test(lb(c)) && !/e-?mail/i.test(lb(c))]
    ];
    const usados = new Set();
    regras.forEach(([val, ok]) => {
      if (!val) return; const c = todos.find(x => !usados.has(x.k) && ok(x)); if (!c) return; usados.add(c.k);
      if (String(C.v2[c.k] ?? '').trim()) return;
      let v = val;
      if (c.tipo === 'simnao') v = /^s/i.test(val) ? 'Sim' : /^n/i.test(val) ? 'Não' : '';
      else if (c.tipo === 'opcoes' || c.tipo === 'multicond') { const ops = c.tipo === 'multicond' ? String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean) : opsDe(c); const nz = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); v = ops.find(o => nz(o) === nz(val)) || ops.find(o => nz(o).startsWith(nz(val).slice(0, 3))) || ''; }
      if (!v) return; C.v2[c.k] = v; C.auto['e2:' + c.k] = 'resposta do cliente (informações complementares)';
    });
  }
  // Itens da proposta aceita (os mesmos do contrato) marcam Sim nos campos Sim/Não ligados a eles (só se ainda vazios).
  // Sem o item, o campo fica em branco: não marca Não. Continua editável.
  const VINCULOS = [
    { campo: /\btef\b.*\bfix|\bfix\w*.*\btef\b/i, item: c => /\btef\b/i.test(c) && !/m[oó]vel|pos\b|smart/i.test(c) },
    { campo: /pdv\s*m[oó]vel|tef\s*m[oó]vel|\bpos\b/i, item: c => /pdv\s*m[oó]vel|tef\s*m[oó]vel|espelho de venda|smart\s*pos|\bpos\b/i.test(c) },
    { campo: /cart[oõ]es?\s*(de\s*)?frota|\bfrota\b/i, item: c => /frota/i.test(c) }
  ];
  function itensProposta() {
    const d = (C && C.p && C.p.dados) || {};
    return [].concat(d.lic || [], d.men || []).filter(r => r && !r.oculto && String(r.desc || '').trim() && String(r.qty ?? '').trim() !== '0').map(r => String(r.desc) + ' ' + String(r.sub || ''));
  }
  function qtdProposta(teste) {
    const d = (C && C.p && C.p.dados) || {};
    return [].concat(d.lic || [], d.men || []).filter(r => r && !r.oculto && teste(String(r.desc || '') + ' ' + String(r.sub || ''))).reduce((a, r) => a + (parseInt(r.qty, 10) || 0), 0);
  }
  function itensDaProposta() {
    if (C.direto) return;
    const its = itensProposta(); if (!its.length) return;
    secoesParam(C.cfg4).forEach(sc => {
      const prefs = porFilial(sc) ? C.pre.filiais.map((_, j) => 'f' + j + '__') : [''];
      sc.campos.forEach(c => {
        if (c.tipo !== 'simnao') return;
        const vin = VINCULOS.find(x => x.campo.test(c.label || '')); if (!vin) return;
        const it = its.find(vin.item); if (!it) return;
        prefs.forEach(pf => { const k = pf + c.k; if (!C.v[k]) { C.v[k] = 'Sim'; C.auto[k] = 'Proposta · ' + it.split(/[.(]/)[0].trim(); } });
        // Lista com quantidade (PDV Móvel): a quantidade do item da proposta entra na 1ª linha, se vazia (só onde não é por filial)
        const g = c.lista && prefs.length === 1 && gruposLista(sc.campos).gs.find(x => x.sn === c), cq = g && g.deps.find(ehQtd);
        if (cq && vin === VINCULOS[1] && C.v[c.k] === 'Sim' && !temValor(C.v[cq.k]) && nLinhas(g, '', C.v) === 1) { const n = qtdProposta(vin.item); if (n > 0) { C.v[cq.k] = String(n); C.auto[cq.k] = 'Proposta · quantidade do item'; } }
      });
    });
  }
  // PDVs TEF da proposta preenchem o campo de quantidade de PDVs / TEF do Pré TASK (só se vazio; continua editável).
  // Central: os PDVs TEF de cada filial (bloco Central da proposta). Posto: Mensalidade TEF + PDVs adicionais.
  const ehCampoPdv = c => ['numero', 'texto', 'opcoes'].includes(c.tipo) && !/m[oó]vel|\bpos\b|smart|pix/i.test(c.label || '')
    && (/(quant\w*|qtde?\.?|n[ºo°.]|n[uú]mero|total)\s.*\b(pdvs?|tef|terminais|caixas|pontos)\b/i.test(c.label || '') || /\b(pdvs?|terminais|caixas)\b.*\b(tef|quant|qtd)/i.test(c.label || '') || /^\s*pdvs?(\s+tef)?\s*$/i.test(c.label || ''));
  const valorPdv = (c, n) => { if (c.tipo !== 'opcoes') return String(n); const o = opsDe(c).find(x => (String(x).match(/\d+/) || [])[0] === String(n)); return o || ''; };
  const pdvCen = f => f && f.comPdv === 'Sem PDV' ? 0 : pdvDe(f); // filial Sem PDV não conta PDVs
  function camposPdv() { const L = []; secoesParam(C.cfg4).forEach(sc => sc.campos.forEach(c => { if (ehCampoPdv(c)) L.push([sc, c]); })); return L; }
  function pdvsDaProposta() {
    if (C.direto) return;
    const d = (C.p && C.p.dados) || {}, men = d.men || [], central = C.pre.tipoBase === 'Central';
    const q = re => men.filter(r => r && re.test(String(r.desc || '').trim())).reduce((a, r) => a + (parseInt(r.qty, 10) || 0), 0);
    const adic = t => /\btef\b/i.test(t) && /\bpdv adicional\b/i.test(t) && !/\bfixo\b/i.test(t); // mesma regra do ehPdvAdic da proposta
    const tef = men.some(r => { const t = String(r && r.desc || '').trim(); return (/^mensalidade tef\b/i.test(t) || (/\btef\b/i.test(t) && /\bpdvs?\b/i.test(t))) && !/licen[cç]a|implanta[cç]|\bpix\b/i.test(t) && !adic(t); }); // mesma regra do ehTef
    const tot = tef ? 1 + q({ test: adic }) : 0;
    camposPdv().forEach(([sc, c]) => {
      const alvos = porFilial(sc) ? C.pre.filiais.map((f, j) => ['f' + j + '__', central ? pdvCen(f) : (j ? 0 : tot)]) : [['', central ? C.pre.filiais.reduce((a, f) => a + pdvCen(f), 0) : tot]];
      alvos.forEach(([pf, n]) => { const k = pf + c.k, v = n > 0 ? valorPdv(c, n) : ''; if (v && !String(C.v[k] ?? '').trim()) { C.v[k] = v; C.auto[k] = 'Proposta · PDVs TEF' + (central ? ' da ' + (C.pre.filiais[parseInt(pf.slice(1), 10)] || {}).cod : ''); } });
    });
  }
  // Mostra embaixo do campo de onde veio a resposta (proposta ou ANP); some quando a pessoa muda a resposta
  function marcarAuto(root) {
    Object.entries(C.auto || {}).forEach(([k, de]) => {
      const el = root.querySelector(`[data-pk="${CSS.escape(k)}"]`); if (!el) return;
      const n = document.createElement('small'); n.className = 'ptauto'; n.textContent = '✓ Preenchido pela ' + de;
      const depois = el.parentElement.querySelector('.ptbsel') || el; depois.after(n);
      const tira = () => { delete C.auto[k]; n.remove(); };
      if (el.dataset.seg) el.addEventListener('click', tira, { once: true }); else el.addEventListener('change', tira, { once: true });
    });
  }
  function ligarSelo(root) {
    root.querySelectorAll('select[data-pk]').forEach(sel => {
      const lab = sel.closest('label') || sel.parentElement; if (!/bandeira/i.test(lab.textContent || '')) return;
      let box = lab.querySelector('.ptbsel'); if (!box) { box = document.createElement('span'); box.className = 'ptbsel'; sel.after(box); }
      const d = () => { const v = sel.value; box.innerHTML = v && !ehOutro(v) ? (logoBand(v) || seloBand(v)) : ''; }; sel.addEventListener('change', d); d();
    });
  }

  // Monta o cabeçalho a partir dos dados antigos (antes do novo Pré TASK)
  function migrar(e4, task, p, v2) {
    const campos = Object.entries((e4 && e4.campos) || {}), val = (e4 && e4.valores) || {};
    const acha = re => (campos.find(([k, x]) => re.test(k) && x && !/\n/.test(x)) || [])[1] || '';
    const achaData = re => { for (const [k, x] of campos) if (re.test(k) && isoDe(x)) return isoDe(x); return ''; };
    const mod = acha(/tipo de start|modalidade/i), modal = /remot/i.test(mod) ? 'Remoto' : /presen|f[ií]sic/i.test(mod) ? 'Presencial' : '';
    const filAnt = [].concat(...Object.keys(val).filter(k => /__fil$/.test(k) && Array.isArray(val[k])).map(k => val[k]));
    const tc = task && task.central;
    let tipo = tc ? (tc.tipo === 'simples' ? 'Simples' : 'Central') : '';
    if (!tipo) { const b = campos.find(([, x]) => /^\s*(posto\s+)?simples\s*$/i.test(x) || /^\s*central\s*$/i.test(x)); if (b) tipo = /simples/i.test(b[1]) ? 'Simples' : 'Central'; else if (filAnt.length > 1) tipo = 'Central'; }
    const filiais = ((tc && tc.filiais && tc.filiais.length) ? tc.filiais : filAnt).map((f, i) => ({ cod: f.cod || 'F' + (i + 1), tipo: f.tipo || 'Posto', cnpj: fmtCnpj(f.cnpj), razao: f.razao || (f.info && f.info.razao) || '', cidade: f.cidade || (f.info && f.info.municipio) || '', uf: f.uf || (f.info && f.info.uf) || '', ...(f.pdv ? { pdv: f.pdv } : {}), ...(f.comPdv ? { comPdv: f.comPdv } : {}), ...(f.regime ? { regime: f.regime, regimeDe: f.regimeDe || '', regimeConf: f.regimeConf || '' } : {}), info: f.info || null, dados: f.dados || null }));
    if (!filiais.length) { const cn = (v2 && v2.cnpj) || p.cnpj; if (dig(cn).length === 14) filiais.push({ cod: 'F1', tipo: 'Posto', cnpj: fmtCnpj(cn), razao: (v2 && v2.razao) || '', cidade: (v2 && v2.cidade) || '', uf: (v2 && v2.uf) || '', info: null, dados: null }); }
    return {
      status: (task && task.status) || 'fut', dataBase: (task && task.dataBase) || achaData(/da[dt]a.*base|base.*da[dt]a/i), start: (task && task.start) || achaData(/start|in[ií]cio da implanta/i), modalidade: (task && task.modalidade) || modal,
      tipoBase: tipo, inclusao: '', centralExistente: '', potencial: '', nome: (tc && tc.nome) || acha(/nome da central|nome do posto/i) || (tipo === 'Simples' ? (((v2 && v2.fantasia) || '').trim() || ((filiais[0] && filiais[0].razao) || '').trim() || p.cliente || '') : ''), f100: (tc && tc.f100) || '', filiais
    };
  }

  /* ---------- Diálogo ---------- */
  let C = null; // contexto aberto
  // 1.12.06.010: fechar o Pré TASK no meio do salvar (enquanto envia um anexo) zerava o contexto: o arquivo subia, mas o
  // Pré TASK não era gravado e o anexo sumia ao abrir de novo. Agora não fecha enquanto salva e, se fechar, o salvar termina.
  let salvando = false, fecharDepois = false;
  window.addEventListener('beforeunload', e => { if (salvando) { e.preventDefault(); e.returnValue = ''; } });
  function dlg() {
    let d = document.getElementById('ptDlg'); if (d) return d;
    estilos();
    d = document.createElement('dialog'); d.id = 'ptDlg'; d.className = 'tkdlg ptdlg cheia'; d.setAttribute('aria-labelledby', 'ptTit');
    d.innerHTML = `<div class="tkdlghead"><h3 id="ptTit">Pré TASK</h3><div class="pthead"><span class="hint" id="ptMsg" role="status"></span><button type="button" id="ptParcial" hidden style="display:none" title="Guarda o que já foi preenchido, mesmo incompleto">Salvar parcial</button><button type="button" class="primary" id="ptSalvar">Salvar</button><button type="button" id="ptFechar" aria-label="Fechar">✕</button></div></div><div id="ptBody"></div>`;
    document.body.appendChild(d);
    d.querySelector('#ptFechar').addEventListener('click', () => { if (salvando) { msg('Aguarde terminar de salvar.'); return; } d.close(); });
    d.querySelector('#ptSalvar').addEventListener('click', () => salvar(false));
    d.querySelector('#ptParcial').addEventListener('click', () => salvar(true));
    d.addEventListener('cancel', e => { if (salvando) { e.preventDefault(); msg('Aguarde terminar de salvar.'); } });
    d.addEventListener('close', () => { if (salvando) fecharDepois = true; else C = null; d.classList.remove('ptsoler'); if (obsLeitura) { obsLeitura.disconnect(); obsLeitura = null; } });
    return d;
  }
  const msg = t => { const m = document.getElementById('ptMsg'); if (m) m.textContent = t || ''; document.querySelectorAll('#ptCorpo .ptpfoot .hint').forEach(x => { x.textContent = t || ''; }); };
  const ICO = t => (window.TK_ICONE ? window.TK_ICONE(t) : '');

  // Se algo der errado ao montar a tela, mostra o erro (em vez de ficar parado em "Carregando…") e deixa tentar de novo
  async function abrir(ctx) {
    try { await montarPre(ctx); }
    catch (e) {
      console.error('Pré TASK:', e);
      const d = document.getElementById('ptDlg'), b = d && d.querySelector('#ptBody'); if (!b) return;
      const onde = String((e && e.stack) || '').split('\n').slice(1, 2).join('').trim().replace(/^at\s+/, '').replace(/https?:\/\/[^/]+\//, '');
      b.innerHTML = `<div class="hint" style="color:var(--danger,#DC2626);line-height:1.5"><b>Não consegui abrir o Pré TASK.</b><br>Erro: ${esc((e && (e.code || e.message)) || String(e))}${onde ? '<br><small>' + esc(onde) + '</small>' : ''}<br>Mande um print desta mensagem para o suporte.</div><p><button type="button" id="ptDeNovo">Tentar de novo</button></p>`;
      b.querySelector('#ptDeNovo').addEventListener('click', () => abrir(ctx));
    }
  }
  // Nenhuma leitura pode deixar a tela parada em "Carregando…" (1.12.16): as essenciais desistem com erro (e botão Tentar de novo),
  // as opcionais (dono, centrais, lead, bandeira da ANP) seguem sem o dado.
  const ESGOTOU = 'tempo-esgotado';
  const prazo = (pr, ms, oque) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('demorou demais para ' + oque + '. Verifique a internet e toque em Tentar de novo'), { code: ESGOTOU })), ms))]);
  const opcional = (pr, ms, padrao) => prazo(Promise.resolve(pr), ms, '').catch(() => padrao);
  async function montarPre(ctx) {
    const d = dlg(); C = { ...ctx, anx: {}, filAtiva: 0 };
    d.querySelector('#ptTit').textContent = 'Pré TASK'; if (window.sgTeamViewer) window.sgTeamViewer.noTopo(d.querySelector('#ptFechar'), '');
    d.querySelector('#ptBody').innerHTML = '<p class="hint">Carregando…</p>'; msg('');
    d.querySelector('#ptSalvar').textContent = ctx.origem === 'proposta' ? 'Salvar e enviar ao TASK' : 'Salvar final';
    if (!d.open) d.showModal();
    const { F, db, pid } = ctx;
    // Cadastro direto no TASK (perfis TASK e ADM): sem proposta nem contrato. Tudo fica no próprio card
    // (tasks/{id}.pre4: cabeçalho, valores e Pré-Contrato; anexos em tasks/{id}/anexos)
    const direto = !pid && !!ctx.task; if (direto) { C.direto = true; C.tid = ctx.task.id; d.querySelector('#ptSalvar').textContent = 'Salvar final'; }
    const ler = async (...c) => { try { const r = await prazo(F.getDoc(F.doc(db, ...c)), 20000, 'ler os dados'); return r.exists() ? r.data() : null; } catch (e) { if (e && e.code === ESGOTOU) throw e; return null; } };
    const json = x => { try { return x && x.json ? JSON.parse(x.json) : null; } catch (e) { return null; } };
    // 1.12.90: os Parâmetros Pré TASK publicados não podem cair no formulário padrão por uma falha de leitura (aparecia
    // "Contato e agenda / O que foi vendido / Operação do cliente"). Tenta 3 vezes; se não conseguir, mostra o erro com "Tentar de novo"
    const lerCfg4 = async () => {
      let erro = null;
      for (let i = 0; i < 3; i++) {
        // 1.12.15.001: "não existe" só vale se o servidor disser. O getDoc comum, com o cache do aparelho com problema (ex.: depois de
        // "Sessão apagada do navegador"), respondia que os Parâmetros não existem e o Pré TASK abria com o modelo padrão
        // (Contato e agenda / O que foi vendido / Operação do cliente). Agora lê do servidor; sem servidor, só aceita a cópia do
        // aparelho se ela tiver o formulário publicado. Sem nada confiável, mostra o erro com "Tentar de novo"
        try {
          const ref = F.doc(db, 'config', 'etapa4');
          let r = null; try { r = await prazo((F.getDocFromServer || F.getDoc)(ref), 20000, 'ler os Parâmetros Pré TASK'); } catch (e) { if (e && e.code === ESGOTOU) throw e; r = await F.getDoc(ref); if (!r.exists() || !r.data().json) throw e; }
          if (!r.exists()) return null; const d = r.data(); if (d.json && !json(d)) throw new Error('Parâmetros Pré TASK publicados ilegíveis'); return d;
        }
        catch (e) { if (e && e.code === ESGOTOU) throw e; erro = e; await new Promise(ok => setTimeout(ok, 700 * (i + 1))); }
      }
      const e = new Error('Não foi possível carregar os Parâmetros Pré TASK publicados (' + ((erro && (erro.code || erro.message)) || 'erro') + '). Verifique a internet e tente de novo.'); e.code = 'parametros'; throw e;
    };
    const tk = direto ? ctx.task : null, pre4 = (tk && tk.pre4) || null;
    const [p, e4, e2, cfg4, pub2, band] = await Promise.all(direto
      ? [{ direto: true, cliente: tk.apelido || tk.razao || '', cnpj: tk.cnpj || '', cidade: [tk.cidade, tk.uf].filter(Boolean).join(' - ') }, pre4, { valores: (pre4 && pre4.v2) || {}, direto: true }, lerCfg4(), ler('publico', 'etapa2'), ler('publico', 'bandeiras')]
      : [ler('propostas', pid), ler('propostas', pid, 'etapa4', 'dados'), ler('propostas', pid, 'etapa2', 'resposta'), lerCfg4(), ler('publico', 'etapa2'), ler('publico', 'bandeiras')]);
    if (!C || (direto ? C.tid !== tk.id : C.pid !== pid)) return;
    BAND_LOGOS = json(band);
    if (!p) { d.querySelector('#ptBody').innerHTML = '<p class="hint">Proposta não encontrada.</p>'; return; }
    // dono e centrais começam junto com os anexos (antes era um depois do outro)
    const prDono = p.owner ? opcional(ler('usuarios', p.owner), 8000, null) : null, prTasks = opcional(F.getDocs(F.collection(db, 'tasks')), 8000, null), prCen = opcional(F.getDocs(F.collection(db, 'centrais')), 8000, null);
    let an = []; if (!direto || !ctx.novo) try { an = (await prazo(F.getDocs(F.collection(db, ...(direto ? ['tasks', tk.id] : ['propostas', pid]), 'anexos')), 20000, 'ler os anexos')).docs.map(x => ({ id: x.id, ...x.data() })); } catch (e) { if (e && e.code === ESGOTOU) throw e; }
    const dono = await prDono;
    // Centrais já cadastradas no TASK (para "Filial Nova em Central"); quem não lê o TASK digita o nome
    const qTasks = await prTasks;
    let centrais = []; try { centrais = [...new Set((qTasks ? qTasks.docs : []).map(x => x.data()).filter(t => !t.removido && t.central && t.central.tipo !== 'simples' && t.central.nome).map(t => t.central.nome.trim()))].sort((a, b) => a.localeCompare(b, 'pt-BR')); } catch (e) {}
    // + as da coleção centrais (criadas no Pré TASK pelo ADM ou gerente, e as do TASK copiadas para quem não lê o TASK)
    const qCen = await prCen; try { centrais = juntarCentrais(centrais, qCen ? qCen.docs.map(x => x.data()).filter(c => c && !c.removido).map(c => c.nome) : []); } catch (e) {}
    if (qTasks && qCen) copiarCentrais(F, db, centrais, new Set(qCen.docs.map(x => x.id)));
    const task = ctx.task || null;
    // 1.12.29.009: contrato assinado na Aprovei (sistema antigo) e sem o Pré-Contrato do cliente. O Pré-Contrato é opcional:
    // tudo o que dependia dele abre para preencher aqui e fica gravado no mesmo lugar (etapa2/resposta), sem e2Em.
    // e2 pode já existir sem o Pré-Contrato (salvo por aqui ou pelo formulário de informações complementares)
    C.semPre = !direto && !!p && !p.e2Em && !(e2 && e2.em) && !!(window.sgAprovei && window.sgAprovei.de(p));
    const v2 = { ...((e2 && e2.valores) || {}) };
    if (C.semPre) {
      const [cid, uf] = String(p.cidade || '').split(/\s+-\s+/), poe2 = (k, x) => { if (x && !String(v2[k] || '').trim()) v2[k] = x; };
      poe2('cnpj', fmtCnpj(p.cnpj)); poe2('razao', p.cliente); poe2('fantasia', p.fantasia); poe2('cidade', cid); poe2('uf', p.uf || uf);
    }
    const pre = e4 && e4.pre ? copia(e4.pre) : migrar(e4, task, p, v2);
    if (task && task.status) pre.status = task.status; // o status do card é o que vale
    // 1.12.14.010: datas e modalidade ajustadas pela Equipe interna Argo no card (datasAj) valem sobre as do Pré TASK salvo
    if (task && task.datasAj) ['dataBase', 'start', 'modalidade'].forEach(k => { if (task[k] !== undefined) pre[k] = task[k]; });
    // 1.12.28.002: modalidade alterada depois do último salvar deste Pré TASK (modalidade.js), pelo card ou por aqui
    if (SM) {
      if (task && task.modAj && task.modalidade && SM.ms(task.modAj.em) >= SM.ms(e4 && e4.em)) { pre.modalidade = task.modalidade; pre.implQuem = task.modQuem || ''; }
      const a = p.implAj ? SM.atual(p) : null; if (a && a.em >= Math.max(SM.ms(e4 && e4.em), SM.ms(task && task.datasAj && task.datasAj.em), SM.ms(task && task.modAj && task.modAj.em))) { pre.modalidade = a.mod; pre.implQuem = a.quem; }
    }
    if (!pre.modalidade) { const im = p.implantacao || (p.dados && p.dados.implantacao); if (im) pre.modalidade = im === 'Remota' ? 'Remoto' : 'Presencial'; } // vem da proposta
    if (SM && pre.modalidade === 'Remoto' && !pre.implQuem && !direto) pre.implQuem = SM.atual(p).quem;
    if (!direto && !p.id) p.id = pid;
    if (pre.tipoBase === 'Central' && !pre.nome) { const f = (v2.fantasia || p.cliente || '').trim(); if (f) pre.nome = /^central\b/i.test(f) ? f : 'Central ' + f; }
    // Antes do aceite do contrato o salvar final não manda o card para o TASK (ele entra sozinho no aceite)
    // 1.12.14.006: antes do aceite do contrato o vendedor adianta os dados (salvar parcial); o salvar final espera o aceite
    Object.assign(C, { p, e4: e4 || {}, e2: e2 || (C.semPre ? { valores: {}, novo: true } : null), cfg4: (window.pretaskCompletar || (x => x))(cfg4 && cfg4.json ? json(cfg4) : copia(window.ETAPA4_PADRAO || { secoes: [] })), cfg2: completarE2(json(pub2) || copia(window.ETAPA2_PADRAO || { secoes: [] })), an, dono, centrais, pre, v: copia((e4 && e4.valores) || {}), v2: copia(v2) });
    botoesAceite();
    // Etapa 3: o que os setores alteraram no TASK (ficha do card, alt) aparece aqui no lugar do valor antigo, para o próximo
    // salvar do Pré TASK levar o valor novo em vez de desfazer. Só a alteração mais nova que o último salvar deste Pré TASK.
    { const alt = task && task.ficha && task.ficha.alt, em4 = e4 && e4.em ? (e4.em.toMillis ? e4.em.toMillis() : e4.em.seconds ? e4.em.seconds * 1000 : 0) : 0;
      if (alt) Object.entries(alt).forEach(([k, a]) => { if (a && a.por && (a.em || 0) > em4) C.v[k] = a.val; }); }
    if (window.pretaskJuntarValores) window.pretaskJuntarValores(C.cfg4, C.v); // Cartões Frota: Adquirente 1/2/3 viraram linhas de um campo só (1.12.33)
    { // Tipo de cliente da proposta sugere Tipo de Base e Inclusão, só quando ainda estão vazios (dá para trocar, como num clique)
      const tc = p.tipoCli || (p.dados && p.dados.tipoCli) || '', P = C.pre;
      if (!P.inclusao && tc) P.inclusao = tc === 'UN nova de Central' ? 'Filial Nova em Central' : 'Base Nova';
      // Central lançada na proposta (nome e filiais, sem F100): vale enquanto o Pré TASK não foi salvo, ou se ainda não tem filiais
      const cen = tc === 'Central' && p.dados && p.dados.central, cfs = cen && Array.isArray(cen.filiais) ? cen.filiais.filter(f => f && (dig(f.cnpj) || String(f.razao || '').trim())) : [];
      if (cen && (!(e4 && e4.pre) || !P.filiais.length) && (!P.tipoBase || P.tipoBase === 'Central')) {
        P.tipoBase = 'Central';
        if (String(cen.nome || '').trim() && (!(e4 && e4.pre) || !P.nome)) P.nome = String(cen.nome).trim();
        if (cfs.length) {
          P.filiais = (cen.filiais || []).filter((f, i) => f && typeof f === 'object' && (i === 0 || dig(f.cnpj) || String(f.razao || '').trim())).slice(0, 60).map((f, i) => ({ cod: String(f.cod || '').trim() || 'F' + (i + 1), tipo: f.tipo || 'Posto', cnpj: fmtCnpj(f.cnpj), razao: f.razao || '', cidade: f.cidade || '', uf: f.uf || '', pdv: f.pdv || 1, info: null, dados: null }));
          if (!P.filiais.some(f => f.cod === P.f100)) P.f100 = '';
        }
      }
      // PDVs TEF por filial (da proposta) completam as filiais que ainda não têm, casando pelo CNPJ
      if (cen && P.tipoBase === 'Central') P.filiais.forEach(f => { if (f.pdv) return; const o = cfs.find(x => dig(x.cnpj) && dig(x.cnpj) === dig(f.cnpj)); if (o && o.pdv) f.pdv = o.pdv; });
      if (!P.tipoBase && (tc === 'Posto' || tc === 'Central')) {
        P.tipoBase = tc === 'Posto' ? 'Simples' : 'Central';
        if (P.tipoBase === 'Simples') { P.filiais = P.filiais.slice(0, 1); P.f100 = ''; if (!P.filiais.length) P.filiais.push({ cod: 'F1', tipo: 'Posto', cnpj: fmtCnpj(C.v2.cnpj || p.cnpj), razao: C.v2.razao || '', cidade: C.v2.cidade || '', uf: C.v2.uf || '' }); }
        if (P.tipoBase === 'Central' && !P.filiais.length) P.filiais.push({ cod: 'F1', tipo: 'Posto', cnpj: '', razao: '', cidade: '', uf: '' });
        if (!P.nome) P.nome = nomeSugerido(P.tipoBase);
      }
      incluirPorTipo(P);
    }
    d.querySelector('#ptTit').textContent = (direto ? (ctx.novo ? 'Novo cadastro direto' : 'Pré TASK · cadastro direto') : 'Pré TASK') + (p.cliente ? ' · ' + p.cliente : '');
    // Rede do cliente na base Argo (Administração › Clientes Argo), ao lado do título
    { const t = d.querySelector('#ptTit'); t.querySelector('.ptargo')?.remove(); const h = window.sgArgo ? window.sgArgo.tag(p.cnpj || (C.v2 && C.v2.cnpj) || '') : ''; if (h) t.insertAdjacentHTML('beforeend', ' <span class="ptargo">' + h + '</span>'); }
    trazerAnexosE2();
    // Sim/Não novo na frente de uma lista (ex.: APP de terceiros, v300): quem já escolheu um item da lista conta como Sim
    secoesParam(C.cfg4).forEach(s => (s.campos || []).forEach(c => { if (!c.simSeTem) return; Object.keys(C.v).forEach(key => { const m = key.match(/^(f\d+__)?(.+)$/); if (m[2] !== c.simSeTem || !String(C.v[key] || '').trim()) return; const g = (m[1] || '') + c.k; if (!C.v[g]) C.v[g] = 'Sim'; }); }));
    camposBase().forEach(c => [c.k, c.k + '__det'].forEach(k => { if (C.v[k] === undefined && C.v['f0__' + k] !== undefined) C.v[k] = C.v['f0__' + k]; }));
    // a Bandeira voltou para a aba Integração: na Central ela é por filial, então o valor salvo na aba Implantação vai para a F1
    if (C.pre.tipoBase === 'Central') camposBand().forEach(c => [c.k, c.k + '__det'].forEach(k => { if (C.v['f0__' + k] === undefined && C.v[k] !== undefined) C.v['f0__' + k] = C.v[k]; }));
    C.auto = {};
    if (p.leadId && !direto) { const ld = await opcional(ler('crm', p.leadId), 8000, null); C.leadCnpj = (ld && ld.cnpj) || ''; }
    await opcional(bandeiraDaAnp(), 8000, null); if (!C || (direto ? C.tid !== tk.id : C.pid !== pid)) return;
    bandeiraDoE2(); legadoDoE2(); complementarDoE2(); itensDaProposta(); pdvsDaProposta();
    desenhar();
    // Pré TASK salvo antes da ordem obrigatória existir: o que já estava completo conta como salvo
    if (e4 && e4.pre && !Array.isArray(e4.valOk) && liberadas()) { C.valOk = proxValOk(secsComFalta(validar(false)), true); C.aba = null; desenhar(); }
    if (e4 && e4.parcial) msg('Salvo parcial' + (e4.por ? ' por ' + e4.por : '') + (e4.em && e4.em.toDate ? ' em ' + e4.em.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '') + '. Complete os obrigatórios para o salvar final.');
  }

  // Certificado e logo já enviados no Pré-Contrato: entram como arquivos já salvos no campo do Pré TASK
  // (Simples: no campo do posto; Central: na F1), só quando o campo ainda não foi preenchido
  function trazerAnexosE2() {
    const doE2 = (C.an || []).filter(a => !a.etapa || a.etapa === 2);
    if (!doE2.length) return;
    const tipoDe = t => /certificad|pfx|\be-?cnpj/i.test(t || '') ? 'cert' : /logo|marca/i.test(t || '') ? 'logo' : '';
    let senhaE2 = ''; (C.cfg2.secoes || []).forEach(sc => (sc.campos || []).forEach(c => { if (/senha/i.test(c.label || '') && /certificad|pfx/i.test(c.label || '') && C.v2[c.k]) senhaE2 = String(C.v2[c.k]); }));
    // sem campo de senha nos Parâmetros: a senha que veio no texto (formulário de informações complementares ou documento enviado depois)
    if (!senhaE2) { const cs = (C.e2 && C.e2.campos) || {}; senhaE2 = String(cs['Arquivos: Senha do certificado'] || cs['Senha do certificado'] || ''); }
    secoesParam(C.cfg4).forEach(sc => sc.campos.forEach(c => {
      if (c.tipo !== 'anexo') return; const t = tipoDe(c.label); if (!t) return;
      const key = (porFilial(sc) ? 'f0__' : '') + c.k; if (C.v[key] !== undefined) return;
      const lista = doE2.filter(a => tipoDe(a.campo) === t || (t === 'cert' && ehPfx(a.nome))).map(a => ({ id: a.id, nome: a.nome, orig: a.nome, tipo: a.tipo || '', tamanho: a.tamanho || 0, doE2: true }));
      if (!lista.length) return; C.v[key] = lista;
      if (t === 'cert' && senhaE2 && C.v[key + '__senha'] === undefined) C.v[key + '__senha'] = senhaE2;
    }));
  }

  /* ---------- Tela ---------- */
  // Sem Pré-Contrato (contrato da Aprovei): os campos do cliente aparecem, mas nenhum é obrigatório
  const semReq = c => ({ ...c, req: false, ...(c.cond ? { cond: Object.fromEntries(Object.entries(c.cond).map(([k, l]) => [k, (l || []).map(x => ({ ...x, req: false }))])) } : {}) });
  const secs2 = () => (C.cfg2.secoes || []).map(s => ({ ...s, campos: (s.campos || []).filter(c => (c.show !== false || c.fixo) && c.tipo !== 'arquivo').map(c => ehRegime(c) ? { ...c, req: true } : C.semPre && !ehComp(c) ? semReq(c) : c) })).filter(s => s.campos.length);
  // Campos do Pré-Contrato marcados "Pré TASK": o cliente não vê, o vendedor completa aqui (gravados junto com o Pré-Contrato)
  // O Regime Tributário também conta como campo do Pré TASK, mas aparece na Implantação (não nos blocos complementares)
  // 1.12.08.008: Homologação de Boleto ganha "Observação" (texto livre, não obrigatório), sempre visível, sem depender do
  // "Vai gerar boletos…?" (solto: fora do grupo do Sim/Não). Entra só no Pré TASK, no fim do bloco, se ainda não houver uma
  // Observação ali. Campo do Pré TASK (pretask): o cliente não vê e não entra no contrato
  function completarE2(cfg) {
    if (window.sgCnpjContabOpc) window.sgCnpjContabOpc(cfg); // CNPJ da contabilidade nunca é obrigatório (1.12.11)
    (cfg && Array.isArray(cfg.secoes) ? cfg.secoes : []).forEach(sc => {
      if (!/homologa/i.test(sc.titulo || '') || !/boleto/i.test(sc.titulo || '')) return;
      const cs = sc.campos = Array.isArray(sc.campos) ? sc.campos : [];
      if (cs.some(c => /^\s*observa/i.test(c.label || ''))) return;
      const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k))); let k = 'boletoObs', n = 2; while (chaves.has(k)) k = 'boletoObs' + n++;
      cs.push({ k, label: 'Observação', tipo: 'textolongo', req: false, show: true, pretask: true, solto: true, abre: true });
    });
    return cfg;
  }
  const ehComp = c => (!!c.pretask && !c.fixo) || ehRegime(c);
  const secs2Cli = () => secs2().map(s => ({ ...s, campos: s.campos.filter(c => !ehComp(c)) })).filter(s => s.campos.length);
  const secs2Comp = () => secs2().map(s => ({ ...s, campos: s.campos.filter(c => ehComp(c) && !ehRegime(c)) })).filter(s => s.campos.length);
  const porFilial = s => C.pre.tipoBase === 'Central' && s.porFilial !== false && C.pre.filiais.length > 0;
  // Sem obrigatórios: o ✓ só aparece quando alguma pergunta foi respondida (algum); sem nada respondido fica o círculo de falta
  function marca(ok, tot, algum) { return !tot ? (algum || algum === undefined ? '<span class="dgm ok" title="Sem obrigatórios">✓</span>' : '<span class="dgm falta" title="Nada respondido ainda"></span>') : ok >= tot ? '<span class="dgm ok" title="Completo">✓</span>' : ok ? '<span class="dgm parcial" title="Incompleto"></span>' : '<span class="dgm falta" title="Falta preencher"></span>'; }
  function marcadores() {
    const P = C.pre, sts = { status: [P.status, P.modalidade].filter(Boolean).length + '/2' };
    const nStatus = [P.status, P.modalidade, P.dataBase, P.start].filter(Boolean).length;
    const base = [P.tipoBase, P.inclusao, P.potencial, P.nome].filter(Boolean).length + (P.filiais.length && P.filiais.every(f => dig(f.cnpj).length === 14 && f.tipo) ? 1 : 0) + (P.tipoBase !== 'Central' || P.f100 || P.inclusao === 'Filial Nova em Central' ? 1 : 0);
    const rg = (C.e2 || C.direto) && campoRegime();
    const m = { status: marca(nStatus, 4), base: rg ? marca(base + ((regFilOn() ? regFilOk() : C.v2[rg.k] && regConfOk()) ? 1 : 0), 7) : marca(base, 6), proposta: marca(1, 1), contrato: marca(C.p.ctAceitoEm || C.direto ? 1 : 0, 1) };
    const conta2 = ss => { let ok = 0, tot = 0, al = 0, vi = 0; ss.forEach(s => { const rs = [contar(s.campos, '', C.v2)].concat(contabPorFil(s) ? C.pre.filiais.slice(1).map((_, j) => contar(s.campos, prefCt(j + 1), C.v)) : []); rs.forEach(r => { ok += r.ok; tot += r.tot; al += r.algum; vi += r.vis; }); }); return marca(ok, tot, vi ? al : undefined); };
    // cadastro direto: sem a aba Pré-Contrato; os complementares (que ficam nas outras abas) continuam valendo
    m.e2 = C.e2 && !C.direto ? conta2(secs2Cli()) : marca(0, 1); secs2Comp().forEach((sc, i) => { m['e2c' + i] = C.e2 ? conta2([sc]) : marca(0, 1); });
    const vv = { ...C.v }; Object.entries(C.anx || {}).forEach(([k, st]) => { if (st && st.salvos) vv[k] = st.salvos.concat(st.novos || []); }); // anexos escolhidos e ainda não salvos também contam
    secoesParam(C.cfg4).forEach((s, i) => { let ok = 0, tot = 0, al = 0, vi = 0; compDentro(i).forEach(sc => { if (!C.e2) { tot++; return; } [contar(sc.campos, '', C.v2)].concat(contabPorFil(sc) ? C.pre.filiais.slice(1).map((_, j) => contar(sc.campos, prefCt(j + 1), C.v)) : []).forEach(r => { ok += r.ok; tot += r.tot; al += r.algum; vi += r.vis; }); }); const gk = chaveSetorFil(secoesParam(C.cfg4), i), prefs = porFilial(s) ? C.pre.filiais.map((_, j) => 'f' + j + '__').filter(pf => !gk || vv[pf + gk] === 'Sim') : ['']; prefs.forEach(pf => { const r = contar(s.campos, pf, vv); ok += r.ok; tot += r.tot; al += r.algum; vi += r.vis; }); m['p' + i] = marca(ok, tot, vi ? al : undefined); });
    m.anexos = `<small class="mdn" title="Arquivos do cliente">${anexosCli().length}</small>`; // 1.12.10.061: quantos arquivos, em vez do ✓
    // a aba Base e posto também mostra pendência das seções de anexos que estão dentro dela
    const psM = secoesParam(C.cfg4), pend = (dest, mk) => { const k = typeof dest === 'number' ? 'p' + dest : dest; if (k !== 'proprio' && !/dgm ok/.test(mk) && /dgm ok/.test(m[k] || '')) m[k] = marca(0, 1).replace('falta', 'parcial'); };
    psM.forEach((s, i) => pend(setorSec(psM, i), m['p' + i]));
    secs2Comp().forEach((sc, i) => { const d = destinoComp(sc); if (d === 'status' || d === 'base') pend(d, m['e2c' + i]); });
    return m;
  }
  // Cadastro direto: o que já se sabe do posto (F100 ou F1, com a consulta do CNPJ) entra nos campos vazios do Pré-Contrato
  function e2DoPosto() {
    if (!C.direto) return;
    const fs = C.pre.filiais || [], f = fs.find(x => x.cod === C.pre.f100) || fs[0]; if (!f) return;
    const i = f.info || {}, v = C.v2, put = (k, x) => { if (x && !String(v[k] || '').trim()) v[k] = x; };
    if (dig(f.cnpj).length === 14) put('cnpj', fmtCnpj(f.cnpj));
    put('razao', f.razao || i.razao); put('fantasia', i.fantasia); put('cidade', f.cidade || i.municipio); put('uf', f.uf || i.uf); put('cep', i.cep);
  }
  // Filial Nova em Central: a contabilidade é a mesma da Central. Os campos vazios do bloco da empresa contábil e do contador
  // já vêm com "Contabilidade mesma da Central" (o vendedor não digita nada); voltando para Base Nova, esse texto sai
  const CONTAB_CENTRAL = 'Contabilidade mesma da Central';
  const ehContabCentral = v => String(v || '').trim().toUpperCase() === CONTAB_CENTRAL.toUpperCase();
  const ehSecContabil = s => /cont[aá]bil|contador/i.test((s && s.titulo) || '');
  const ehSecFinanc = s => /financeir/i.test((s && s.titulo) || '');
  const ehSecBoleto = s => /boleto|banc[aá]ri/i.test((s && s.titulo) || '');
  const contabPorFil = sc => (ehSecContabil(sc) || ehSecFinanc(sc) || ehSecBoleto(sc)) && !!C.pre && C.pre.tipoBase === 'Central' && (C.pre.filiais || []).length > 1;
  const prefCt = j => 'f' + j + '__ct_';
  const rotCt = (sc, l) => (ehSecFinanc(sc) ? 'Financeiro' : ehSecBoleto(sc) ? 'Boleto' : 'Contador') + ' · ' + l; // rótulo legível das filiais (não confunde com campos de outros blocos)
  const filialEmCentral = () => !!C.pre && C.pre.tipoBase === 'Central' && C.pre.inclusao === 'Filial Nova em Central';
  function contabilDaCentral() {
    if (!C.v2) return;
    const on = filialEmCentral(), tipos = ['texto', 'textolongo', 'email', 'telefone', 'cpf', 'cnpj'];
    secs2().filter(ehSecContabil).forEach(s => s.campos.forEach(c => {
      if (!tipos.includes(c.tipo || 'texto')) return;
      const v = String(C.v2[c.k] || '').trim();
      if (on && !v) C.v2[c.k] = CONTAB_CENTRAL; else if (!on && ehContabCentral(v)) C.v2[c.k] = '';
      if (C.pre.tipoBase === 'Central') C.pre.filiais.forEach((f, j) => { if (!j) return; const k = prefCt(j) + c.k, x = String(C.v[k] || '').trim(); if (on && !x) C.v[k] = CONTAB_CENTRAL; else if (!on && ehContabCentral(x)) C.v[k] = ''; });
    }));
  }
  const notaContabCentral = sc => ehSecContabil(sc) && filialEmCentral() ? `<p class="ptnote full">Filial Nova em Central: preenchido com "${CONTAB_CENTRAL}". Se esta filial tiver outra contabilidade, troque pelos dados dela.</p>` : '';
  // Filial Nova em Central: o Nome da Central acompanha a "Central que recebe a filial" enquanto não foi trocado à mão
  // (vazio, a sugestão "Central " + nome fantasia, ou o nome da Central escolhida antes). Voltando para Base Nova, volta a sugestão
  const nomeSegueCentral = (nome, centralAntes) => { const n = String(nome || '').trim(); return !n || n === nomeSugerido('Central') || nomeEhSugestao(n) || (!!centralAntes && n === String(centralAntes).trim()); };
  function nomeDaCentral() {
    const P = C.pre; if (!P || P.tipoBase !== 'Central') return;
    const ce = String(P.centralExistente || '').trim();
    if (filialEmCentral() && ce) { if (nomeSegueCentral(P.nome, C.centralAntes)) P.nome = ce; }
    else if (C.centralAntes && String(P.nome || '').trim() === String(C.centralAntes).trim()) P.nome = nomeSugerido('Central');
    C.centralAntes = filialEmCentral() ? ce : '';
  }
  function ligarNomeCentral(corpo) {
    if (corpo._nomeCen) return; corpo._nomeCen = true;
    const sync = ev => {
      const ce = ev.target.closest && ev.target.closest('[data-hk="centralExistente"]'); if (!ce) return;
      const nome = corpo.querySelector('[data-hk="nome"]'), v = ce.value.trim(); if (!nome || !v) return;
      if (ce.dataset.cen != null && !centralNaLista(v)) return; // na busca, só acompanha quando escolhe uma Central da lista
      if (nomeSegueCentral(nome.value, C.centralAntes)) { nome.value = v; nome.classList.remove('erro', 'falta'); C.pre.nome = v; }
      C.centralAntes = v;
    };
    corpo.addEventListener('input', sync); corpo.addEventListener('change', sync);
  }
  function desenhar() {
    e2DoPosto(); contabilDaCentral(); nomeDaCentral();
    const body = document.getElementById('ptBody'), M = marcadores(), ps = secoesParam(C.cfg4);
    if (C.valOk == null) C.valOk = new Set(Array.isArray(C.e4.valOk) ? C.e4.valOk : []); // seções da Validação já salvas completas (ordem obrigatória do vendedor)
    const lib = liberadas();
    const nav = (id, t, ic) => { const tr = lib && ORDEM_IDS.has(id) && !lib.has(id); return `<button type="button" class="dgnav${tr ? ' pttrava' : ''}" data-pt="${id}" aria-selected="false"${tr ? ' aria-disabled="true" title="Salve a seção anterior completa para liberar esta"' : ''}>${ICO(ic || t)}<span>${esc(t)}</span>${tr ? LOCK : ''}${M[id] || ''}</button>`; };
    const g = t => `<span class="ptnote" style="padding:10px 14px 2px;text-transform:uppercase;letter-spacing:.06em;font-size:10.5px;font-weight:600">${t}</span>`;
    body.innerHTML = `<div class="dgwrap" id="ptWrap">
      <nav class="dgmenu" aria-label="Seções do Pré TASK">${g('Validação')}${nav('status', 'Status e datas', 'status')}${nav('base', 'Implantação', 'posto')}${secs2Comp().map((sc, i) => destinoComp(sc) !== 'proprio' ? '' : nav('e2c' + i, tituloComp(sc.titulo), 'contato')).join('')}${ps.map((s, i) => setorSec(ps, i) === 'proprio' && ehSecVal(s) ? nav('p' + i, s.titulo, s.titulo) : '').join('')}
        ${g('Dos passos anteriores')}${nav('proposta', 'Proposta', 'lista')}${C.direto ? '' : nav('e2', 'Pré-Contrato', 'pessoas')}${nav('contrato', 'Contratos e Termos', 'lista')}${nav('anexos', 'Anexos', 'clipe')}
        ${ps.some((s, i) => setorSec(ps, i) === 'proprio' && !ehSecVal(s)) ? g('Parâmetros Pré TASK') : ''}${ps.map((s, i) => setorSec(ps, i) !== 'proprio' || ehSecVal(s) ? '' : nav('p' + i, s.titulo, s.titulo)).join('')}</nav>
      <div class="dgcorpo" id="ptCorpo">
        ${injeta(painelStatus(), dentroDe('status', ps))}${painelBase(dentroDe('base', ps))}${painelE2c()}${painelProposta()}${painelE2()}${painelContrato()}${painelAnexos()}${ps.map((s, i) => setorSec(ps, i) === 'proprio' ? painelParam(s, i) : '').join('')}
      </div></div>`;
    const corpo = document.getElementById('ptCorpo');
    // Fotos do TeamViewer (teamviewer.js): as mesmas do card do TASK. No cadastro direto, só ADM e TASK lançam; a Diretoria só vê
    if (window.sgTeamViewer) window.sgTeamViewer.noTopo(document.getElementById('ptFechar'), C.pid || C.tid || '', () => { if (!C) return null; const so = window.argoFbSoLeitura || {};
      return { F: C.F, db: C.db, perfil: C.perfil, chave: C.pid || C.tid, nome: (C.pre && C.pre.nome) || (C.p && C.p.cliente) || '', filiais: ((C.pre && C.pre.filiais) || []).map(f => f && f.cod).filter(Boolean), pode: !so.on && !(so.tk && C.direto) }; });
    if (aguardaAceite()) corpo.insertAdjacentHTML('afterbegin', `<p class="ptaceite" role="note">${LOCK}<span><b>Contrato aguardando aceite.</b> Você já pode adiantar os dados deste Pré TASK e usar <b>Salvar parcial</b>. O salvar final libera quando o contrato for aceito.</span></p>`);
    // Salvar parcial também no fim de cada tela de Validação
    corpo.querySelectorAll(':scope > [data-ptp]').forEach(pn => { const id = pn.dataset.ptp; if (id !== 'status' && id !== 'base' && !(/^e2c\d+$/.test(id) && C.e2) && !(id === 'e2' && C.direto) && !/^p\d+$/.test(id)) return; pn.insertAdjacentHTML('beforeend', '<div class="ptpfoot"><span class="hint" role="status"></span><button type="button" data-ptparc="1">Salvar parcial</button></div>'); });
    corpo.addEventListener('click', ev => { if (ev.target.closest('[data-ptparc]')) salvar(true); });
    ligarAnexosCli(corpo);
    ligarCampos(corpo); sincronizar(corpo); ligarAnexos(corpo, C.anx, msg); ligarSelo(corpo); marcarAuto(corpo); ligarTermos(corpo); ligarTermosCt(corpo); ligarRegime(corpo); ligarSefaz(corpo); ligarContatos(corpo); ligarMesmoEmail(corpo); ligarNomeCentral(corpo);
    if (window.SgPista) window.SgPista.ligar(corpo);
    corpo.addEventListener('pt-mudou', ev => { cabecalhoMudou(ev); conferirFinal(); });
    corpo.addEventListener('input', () => conferirFinal()); corpo.addEventListener('change', () => conferirFinal());
    conferirFinal(true);
    body.querySelector('.dgmenu').addEventListener('click', ev => { const b = ev.target.closest('[data-pt]'); if (b) mostrar(b.dataset.pt); });
    mostrar(C.aba || primeiraAberta() || 'status');
    ligarBase();
    modalMudou(); { const b = body.querySelector('[data-ptmodal]'); if (b) b.addEventListener('click', abrirModal); }
    destacarFaltas();
    aplicarLeitura();
  }
  /* ---------- Ordem obrigatória da Validação (vendedor) ---------- */
  // Quem preenche pela proposta (vendedor, sem perfil ADM) só abre a próxima seção da Validação depois de salvar a anterior
  // com os obrigatórios preenchidos. Seção já salva continua aberta para editar. ADM, equipe do TASK e cadastro direto: livres.
  // As seções salvas ficam em etapa4/dados.valOk. "Dos passos anteriores" e os Parâmetros fora da Validação não entram na ordem.
  const LOCK = '<svg class="pttrv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  let ORDEM_IDS = new Set();
  function ordemVal() {
    const ps = secoesParam(C.cfg4), ids = ['status', 'base'];
    if (C.e2) secs2Comp().forEach((sc, i) => { if (destinoComp(sc) === 'proprio') ids.push('e2c' + i); }); // sem o Pré-Contrato do cliente não dá para preencher: fica fora da ordem
    ps.forEach((s, i) => { if (setorSec(ps, i) === 'proprio' && ehSecVal(s)) ids.push('p' + i); });
    ORDEM_IDS = new Set(ids); return ids;
  }
  /* 1.12.14.006: contrato ainda sem aceite (passo 3 aguardando): dá para adiantar o Pré TASK e salvar parcial, mas o salvar
     final (que conclui o passo 4 e manda o card ao TASK) só libera depois do aceite do contrato. Vale para todos os perfis. */
  const aguardaAceite = () => !!C && C.origem === 'proposta' && !C.direto && !!C.p && !C.p.ctAceitoEm;
  const ACEITE_TXT = 'O salvar final libera depois do aceite do contrato. Até lá, adiante os dados e use "Salvar parcial".';
  function botoesAceite() {
    const bt = document.getElementById('ptSalvar'), pa = document.getElementById('ptParcial'); if (!bt || !pa) return;
    const on = aguardaAceite();
    bt.classList.toggle('semaceite', on);
    if (on) { bt.innerHTML = LOCK + 'Finalizar após o aceite'; bt.setAttribute('aria-disabled', 'true'); bt.title = ACEITE_TXT; }
    else if (bt.classList.contains('semaceite') || bt.querySelector('.pttrv')) { bt.textContent = C && C.origem === 'proposta' && !C.direto ? 'Salvar e enviar ao TASK' : 'Salvar final'; bt.removeAttribute('aria-disabled'); bt.title = ''; }
    pa.hidden = !on; pa.style.display = on ? '' : 'none';
  }
  const ehAdm = pf => !!pf && (pf.papel === 'adm' || (Array.isArray(pf.papeis) && pf.papeis.includes('adm')));
  const travaOrdem = () => !!C && C.origem === 'proposta' && !C.direto && !ehAdm(C.perfil) && !(C.e4 && C.e4.pre && !C.e4.parcial);
  // null = sem trava; senão, as seções abertas: as já salvas + a primeira ainda não salva
  /* ---------- Somente leitura (vendedor) ---------- */
  // Depois do salvar final (card lançado no TASK, botão DADOS no card), quem é só vendedor abre o Pré TASK para olhar, sem alterar.
  // ADM e equipe do TASK continuam editando. Um salvar parcial de ADM/TASK volta o card para "Pré TASK" e libera o vendedor de novo.
  const finalSalvo = () => {
    if (C.task && typeof C.task.preOk === 'boolean') return C.task.preOk;
    return !C.direto && !!C.e4 && !C.e4.parcial && !!(C.e4.pre || (C.p && C.p.e4Em));
  };
  // 1.12.53: depois de lançado no TASK, só o ADM e quem é só TASK alteram. Quem tem TASK e também Vendedor fica só lendo, como o vendedor
  const temPapel = (pf, x) => !!pf && (pf.papel === x || (Array.isArray(pf.papeis) && pf.papeis.includes(x)));
  const podeAlterarLancado = pf => temPapel(pf, 'adm') || (temPapel(pf, 'task') && !temPapel(pf, 'vendedor'));
  // 1.12.61: Pré TASK de proposta: o Firestore só deixa gravar o ADM e o vendedor da proposta (propostas/{id}/etapa4). Para os
  // outros a tela já abre só para leitura (sem Salvar), em vez de deixar mexer e dar permission-denied. O vendedor só até o lançamento.
  // Cadastro direto no TASK (grava no card): regra de antes (ADM, ou só TASK respeitando o setor)
  const souDono = () => !!C && !!C.p && !!C.p.owner && C.p.owner === ((C.perfil && C.perfil.uid) || (perfil && perfil.uid));
  const soLeitura = () => {
    if (!C || !C.p || C.novo) return false;
    if (C.direto) return !podeAlterarLancado(C.perfil) && finalSalvo();
    return !(temPapel(C.perfil, 'adm') || ((souDono() || C.daRevenda) && !finalSalvo())); // daRevenda: proposta de um colega da mesma revenda (regra em firestore.rules)
  };
  const leituraTxt = () => finalSalvo() ? 'Somente leitura: o Pré TASK já foi lançado no TASK. Para alterar algum dado, fale com um ADM.'
    : 'Somente leitura: o Pré TASK é preenchido pelo vendedor da proposta, por alguém da mesma revenda ou por um ADM.';
  // 1.12.57: depois de lançado, quem é só TASK e tem setor (Usuários → Setor no TASK) altera só os blocos do seu setor. Sem setor, altera tudo.
  // Cada bloco do Pré TASK vai para o módulo do TASK de mesmo nome (TEF / PIX, Integração, Homologação de Boleto, Conciliação…);
  // Status, Implantação e os passos anteriores ficam com o módulo Implantação
  const setoresTrava = () => {
    if (!C || !C.p || !C.direto || C.novo || !finalSalvo() || soLeitura()) return null;
    const pf = C.perfil; if (temPapel(pf, 'adm')) return null;
    const st = pf && Array.isArray(pf.setores) ? pf.setores : []; return st.length ? st : null;
  };
  // 1.12.28.002: a modalidade continua podendo mudar com o Pré TASK só leitura (depois do lançamento) ou com o bloco de outro setor.
  // Quem pode está em modalidade.js; grava na hora, sem passar pelo salvar do Pré TASK
  const SM = window.sgModalidade;
  const ctxModal = () => ({ F: C.F, db: C.db, perfil: C.perfil, p: C.direto ? null : C.p, t: C.task || null, daRevenda: !!C.daRevenda });
  // ADM: o botão aparece também com o Pré TASK aberto para edição e ainda sem card, porque ali a escolha só vai para a
  // proposta (e para os pontos) no salvar final. Cadastro direto não tem proposta: segue pelo salvar.
  const admModal = () => !soLeitura() && !C.direto && temPapel(C.perfil, 'adm');
  const podeSoModal = () => {
    if (!SM || !C || !C.p || C.novo) return false;
    if (!soLeitura() && !admModal()) { const st = setoresTrava(), im = modsTop().find(m => /implant/.test(normT(m.titulo))); if (!st || st.includes(im ? im.id : 'impl')) return false; }
    return SM.pode(C.perfil, ctxModal());
  };
  function abrirModal() {
    if (!podeSoModal()) return;
    const tela = { mod: C.pre.modalidade || '', quem: C.pre.implQuem || '' };
    // Em edição, a tela pode ter escolha ainda não salva: a janela abre com ela, mas compara com o que está gravado
    SM.abrir({ ...ctxModal(), ...(admModal() ? { ini: tela } : { antes: tela }), aoSalvar: n => {
      if (!C) return; C.pre.modalidade = n.mod; C.pre.implQuem = n.quem;
      const corpo = document.getElementById('ptCorpo'); if (!corpo) return;
      [['modalidade', n.mod], ['implQuem', n.quem]].forEach(([k, v]) => corpo.querySelectorAll(`[data-hk="${k}"] button`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))));
      modalMudou(); msg('Modalidade alterada para ' + SM.rotulo(n.mod, n.quem) + '.');
    } });
  }
  // Remoto pede quem implanta; a nota avisa quando a modalidade ficou diferente da proposta
  function modalMudou() {
    const corpo = document.getElementById('ptCorpo'); if (!corpo || !C || !C.pre) return;
    const q = corpo.querySelector('[data-implquem]'), n = corpo.querySelector('[data-modnota]');
    if (q) q.hidden = C.pre.modalidade !== 'Remoto'; if (n) n.textContent = SM && !C.direto ? SM.nota(C.p, C.pre.modalidade) : '';
  }
  const raizT = s => normT(s).split(/[^a-z0-9]+/).filter(w => w.length >= 3).map(w => w.replace(/(oe)?s$/, ''));
  const modsTop = () => ((window.TK_MODS || window.MODULOS_PADRAO || {}).secoes || []).filter(m => !m.pai);
  function setorDoPainel(sec) {
    const ms = modsTop(), impl = ms.find(m => /implant/.test(normT(m.titulo))), padrao = impl ? impl.id : 'impl';
    if (/^(status|base|proposta|e2|contrato|anexos)$/.test(sec.dataset.ptp)) return padrao;
    const h = sec.querySelector(':scope > h4'), t = raizT(h && h.firstChild ? h.firstChild.textContent : '');
    const m = t.length && ms.find(x => raizT(x.titulo)[0] === t[0]); return m ? m.id : padrao;
  }
  function travarPorSetor(body, st) {
    const nomes = st.map(id => (modsTop().find(m => m.id === id) || {}).titulo || id).join(', ');
    body.querySelectorAll('#ptCorpo section.dgpainel[data-ptp]').forEach(sec => {
      const sid = setorDoPainel(sec); if (st.includes(sid)) return;
      if (!sec.querySelector(':scope > .ptleitura')) { const dono = (modsTop().find(m => m.id === sid) || {}).titulo || 'outro setor'; (sec.querySelector(':scope > h4') || sec).insertAdjacentHTML('afterend', `<p class="ptleitura" role="note">${LOCK}<span>Somente leitura: este bloco é do setor ${esc(dono)}. Você altera os blocos de ${esc(nomes)}.</span></p>`); }
      travarCampos(sec);
    });
  }
  const LIVRE_LER = '[data-ptmodal],.dgnav,[data-ptfi],[data-pta],[data-ptanexo],[data-pt],[data-pttc-ver],[data-pttc-pdf],[data-sgavis],[data-sgabx],[data-sgaf],[data-sgacp],[data-olho]';
  let obsLeitura = null;
  function travarCampos(root) { root.querySelectorAll('input,select,textarea,button').forEach(x => { if (!x.disabled && !x.matches(LIVRE_LER)) x.disabled = true; }); }
  function aplicarLeitura() {
    const d = dlg(), on = soLeitura(), body = document.getElementById('ptBody');
    d.classList.toggle('ptsoler', on);
    if (obsLeitura) { obsLeitura.disconnect(); obsLeitura = null; }
    const st = !on && body && setoresTrava();
    if (st) { travarPorSetor(body, st); obsLeitura = new MutationObserver(() => { const s2 = setoresTrava(); if (s2) travarPorSetor(body, s2); }); obsLeitura.observe(body, { childList: true, subtree: true }); return; }
    if (!on || !body) return;
    const corpo = document.getElementById('ptCorpo');
    if (corpo && !corpo.querySelector('.ptleitura')) corpo.insertAdjacentHTML('afterbegin', `<p class="ptleitura" role="note">${LOCK}<span>${esc(leituraTxt() + (podeSoModal() ? ' A Modalidade de Implantação você altera aqui, em Status e datas.' : ''))}</span></p>`);
    travarCampos(body);
    // partes que se redesenham depois (filial, anexos, campos condicionais) também ficam travadas
    obsLeitura = new MutationObserver(() => { if (soLeitura()) travarCampos(body); });
    obsLeitura.observe(body, { childList: true, subtree: true });
  }
  function liberadas() {
    const ids = ordemVal(); if (!travaOrdem()) return null;
    const ok = C.valOk || new Set(), lib = new Set(ids.filter(id => ok.has(id))), prox = ids.find(id => !ok.has(id));
    if (prox) lib.add(prox); return lib;
  }
  function primeiraAberta() { const lib = liberadas(); if (!lib) return null; return ordemVal().find(id => lib.has(id) && !(C.valOk || new Set()).has(id)) || null; }
  const tituloNav = id => (document.querySelector(`#ptWrap .dgnav[data-pt="${id}"] span`) || {}).textContent || 'a seção anterior';
  function painelDe(id) { const emb = document.querySelector(`#ptCorpo .ptemb[data-ptp="${id}"]`); return emb ? (emb.parentElement.closest('[data-ptp]') || { dataset: { ptp: 'base' } }).dataset.ptp : id; }
  const secsComFalta = r => new Set(r.faltas.map(x => x[0]).concat(r.secFalta || []).map(painelDe));
  // Seções salvas depois deste salvar: em ordem, a partir das já salvas, entram as completas que a pessoa abriu
  // (sem trava, ou na migração, basta estar completa)
  function proxValOk(falta, livre) {
    const ok = new Set(C.valOk || []); livre = livre || !travaOrdem();
    for (const id of ordemVal()) { if (ok.has(id)) continue; if (falta.has(id) || (!livre && !(C.vistos && C.vistos.has(id)))) break; ok.add(id); }
    return ok;
  }
  function mostrar(id) {
    let emb = document.querySelector(`#ptCorpo .ptemb[data-ptp="${id}"]`);
    if (emb) id = (emb.parentElement.closest('[data-ptp]') || { dataset: { ptp: 'base' } }).dataset.ptp;
    // cadastro direto: ao abrir o Pré-Contrato, traz o CNPJ, a razão social e a cidade do posto já informados na Implantação
    // cadastro direto não tem a aba Pré-Contrato (os dados do contrato não se aplicam e não são exigidos)
    if (id === 'e2' && C.direto) id = 'status';
    // Vendedor: as seções da Validação abrem na ordem, cada uma depois de salva completa a anterior
    const lib = liberadas();
    if (lib && ORDEM_IDS.has(id) && !lib.has(id)) { const alvo = primeiraAberta() || 'status'; msg(`Salve "${tituloNav(alvo)}" com os obrigatórios preenchidos para liberar "${tituloNav(id)}".`); id = alvo; emb = null; }
    if (C.vistos) C.vistos.add(id); else C.vistos = new Set([id]);
    C.aba = id;
    if (emb) setTimeout(() => emb.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
    document.querySelectorAll('#ptWrap .dgnav').forEach(b => b.setAttribute('aria-selected', String(b.dataset.pt === id)));
    document.querySelectorAll('#ptCorpo > [data-ptp]').forEach(p => { p.hidden = p.dataset.ptp !== id; });
  }
  const painel = (id, titulo, sub, html) => `<section class="dgpainel ptpainel" data-ptp="${id}" hidden><h4>${esc(titulo)}${sub ? `<small>${sub}</small>` : ''}</h4>${html}</section>`;
  const seg = (k, ops, val, cls) => `<div class="ptseg ${cls || ''}" data-hk="${k}" data-seg="1">${ops.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<button type="button" data-v="${esc(v)}" aria-pressed="${val === v}">${esc(t)}</button>`; }).join('')}</div>`;
  function respCadastro() {
    const e4 = C.e4; if (e4 && e4.por) return `${quemHtml(e4.por, e4.porEmail)}<small>${e4.em ? 'salvou em ' + esc(fmtTs(e4.em)) : ''}</small>`;
    return `<small>Será ${esc(C.perfil.nome || C.perfil.email || 'você')} ao salvar</small>`;
  }
  // Data da Base: máximo (e sugestão) = Data do Start - N dias corridos (1.12.10.009: a regra era no Start, a partir da Base + N;
  // o Diego pediu para inverter). N depende da Conversão de Dados (1.12.06.011):
  // Conversão Não, ou Sim com um Sistema Legado da lista = 3 dias; Sim com Outros (ou ainda sem resposta) = 7 dias
  const DIAS_START_CURTO = 3, DIAS_START_LONGO = 7;
  function convStart() {
    const sec = ((C && C.cfg4 && C.cfg4.secoes) || []).find(ehSecBase), cs = (sec && sec.campos) || [];
    const conv = cs.find(c => c.tipo === 'simnao'), leg = cs.find(ehLegado) || cs.find(c => /legado|sistema/i.test(c.label || '') && c.tipo !== 'simnao');
    const corpo = document.getElementById('ptCorpo'), el = k => corpo && k ? corpo.querySelector(`[data-pk="${CSS.escape(k)}"]`) : null;
    const ler = c => { if (!c) return ''; const e = el(c.k); if (!e) return String((C && C.v && C.v[c.k]) || ''); return e.dataset.seg ? (e.querySelector('[aria-pressed=true]')?.dataset.v || '') : e.value; };
    const cv = ler(conv), lv = String(ler(leg)).trim();
    return { conv: cv, legado: lv, curto: cv === 'Não' || (cv === 'Sim' && !!lv && !ehOutro(lv.split(':')[0])) };
  }
  const diasStart = () => convStart().curto ? DIAS_START_CURTO : DIAS_START_LONGO;
  // 1.12.08.012: cards importados do TASK antigo (cadastro direto que veio com os checklists antigos) têm Data da Base e Data do
  // Start livres: sem o mínimo de hoje, sem os 3/7 dias depois da Base e sem mover o Start sozinho (pedido do Diego).
  // Cadastro direto criado no app começa com checklists vazios, então segue a regra
  const datasLivres = () => !!(C && C.direto && C.task && ((Array.isArray(C.task.checklists) && C.task.checklists.length) || C.task.importado));
  function notaBase() {
    if (datasLivres()) return 'Card importado do TASK antigo: Data da Base e Data do Start livres, sem a regra de dias';
    const s = convStart(), n = s.curto ? DIAS_START_CURTO : DIAS_START_LONGO;
    const pq = s.conv === 'Não' ? 'sem conversão de dados' : s.curto ? 'conversão de um sistema da lista' : s.conv === 'Sim' && s.legado ? 'conversão de sistema Outros' : s.conv === 'Sim' ? 'escolha o Sistema Legado: com um da lista cai para ' + DIAS_START_CURTO + ' dias' : 'com Conversão Não, ou Sim com um Sistema Legado da lista, cai para ' + DIAS_START_CURTO + ' dias';
    return `Até ${n} dias corridos antes da Data do Start (${pq})`;
  }
  const somaDias = (b, dias) => { const m = String(b || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return ''; const d = new Date(+m[1], +m[2] - 1, +m[3] + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const baseDoStart = (st, dias) => somaDias(st, -(dias || diasStart()));
  function painelStatus() {
    const P = C.pre, p = C.p, email = (C.dono && C.dono.email) || p.vendedorEmail || '';
    // 1.13.6: status do TASK é automático (puxado pelos setores); aqui só aparece
    const ST = { fut: 'Aguardando início', and: 'Em andamento', fin: 'Finalizado' }, tid = (C.task && C.task.id) || C.tid || C.pid;
    const stTxt = (tid && window.TK_statusTxt && window.TK_statusTxt(tid)) || (C.task && C.task.preOk ? ST[C.task.status] || ST.fut : 'Em preparação');
    return painel('status', 'Status e datas', 'o status do TASK muda sozinho conforme os setores trabalham', `<div class="ptsec"><h5>Status</h5><div class="ptgrid">
      <div class="full ptlin1"><div class="ptf"><span>Status do TASK</span><div class="ptro">${esc(stTxt)}<small>automático: muda sozinho conforme os setores trabalham</small></div></div>
        <div class="ptf"><span>Modalidade de Implantação <b>*</b></span>${seg('modalidade', ['Presencial', 'Remoto'], P.modalidade)}
          ${podeSoModal() ? '<button type="button" class="ptmodal" data-ptmodal>Alterar modalidade</button>' + (admModal() ? '<small class="ptauto">Grava na hora na proposta e nos pontos, sem salvar o Pré TASK.</small>' : '') : ''}</div>
        ${C.direto ? '' : `<div class="ptf" data-implquem${P.modalidade === 'Remoto' ? '' : ' hidden'}><span>Quem faz a implantação remota</span>${seg('implQuem', [['Argo', 'Remoto Argo'], ['Revenda', 'Remoto Revenda']], P.implQuem || '')}</div><small class="ptauto full" data-modnota></small>`}</div>
      <div class="full ptlin"><label class="ptf"><span>Data do Start</span><input type="date" data-hk="start" value="${esc(P.start || '')}"></label>
        <label class="ptf"><span>Data da Base</span><input type="date" data-hk="dataBase" value="${esc(P.dataBase || '')}" title="${esc(notaBase())}"><small class="ptauto" data-notabase>${esc(notaBase())}</small></label></div>
      <div class="full ptlin"><div class="ptf"><span>Responsável pelo Cadastro</span><div class="ptro">${respCadastro()}</div></div>
      ${C.direto ? `<div class="ptf"><span>Origem</span><div class="ptro">Cadastro direto no TASK<small>sem proposta e sem contrato</small></div></div>` : `<div class="ptf"><span>Responsável pela Proposta</span><div class="ptro">${quemHtml(p.vendedor || (C.dono && C.dono.nome) || '', email)}<small>elaborou e enviou a proposta</small></div></div>`}</div>
    </div></div>`);
  }
  // PDVs com TEF da filial: vêm da proposta (Central); padrão 1
  const pdvDe = f => { const n = parseInt(f && f.pdv, 10); return n > 0 ? Math.min(n, 99) : 1; };
  // 1.12.10.010: na tabela de filiais da Central, "Com ou Sem PDV" (obrigatório) no lugar de "PDVs TEF". A quantidade de PDVs
  // da proposta continua guardada na filial (f.pdv) e ainda preenche o campo de PDVs; filial "Sem PDV" não recebe quantidade
  const COMPDV = ['Com PDV', 'Sem PDV'];
  // Filial Nova em Central: a F100 é a da Central que recebe a filial, então a coluna F100 some e não é exigida
  const pedeF100 = () => !!C.pre && C.pre.tipoBase === 'Central' && C.pre.inclusao !== 'Filial Nova em Central';
  function linhaFil(f, i, central) {
    const on = central && pedeF100() && C.pre.f100 === f.cod;
    return `<tr data-fi="${i}" class="${on ? 'f100' : ''}"><td class="cod"><input data-ff="cod" value="${esc(f.cod)}" aria-label="Código da filial ${i + 1}"></td>
      <td class="tp"><select data-ff="tipo" aria-label="Posto ou Loja"><option value="">Escolha</option>${['Posto', 'Loja'].map(o => `<option${f.tipo === o ? ' selected' : ''}>${o}</option>`).join('')}</select></td>
      ${central ? `<td class="pdv"><select data-ff="compdv" aria-label="Com ou Sem PDV da filial ${i + 1}"><option value="">Escolha</option>${COMPDV.map(o => `<option${f.comPdv === o ? ' selected' : ''}>${o}</option>`).join('')}</select></td>` : ''}
      <td class="cn"><input data-ff="cnpj" inputmode="numeric" placeholder="00.000.000/0000-00" value="${esc(f.cnpj)}" aria-label="CNPJ"></td>${regFilOn() ? regFilTd(f, i) : ''}
      <td><input data-ff="razao" placeholder="Vem da consulta do CNPJ" value="${esc(f.razao)}" aria-label="Razão social"></td>
      <td><input data-ff="cidade" placeholder="Cidade - UF" value="${esc([f.cidade, f.uf].filter(Boolean).join(' - '))}" aria-label="Cidade"></td>
      ${central && pedeF100() ? `<td class="f1"><input type="radio" name="ptf100" data-ff="f100" ${on ? 'checked' : ''} aria-label="Esta é a F100">${on ? '<span class="tag100">F100</span>' : ''}</td>` : ''}</tr>`;
  }
  // Regime Tributário: não é pedido ao cliente (sai do link do Pré-Contrato). É exigido aqui, na Implantação.
  // Fica gravado junto com o Pré-Contrato (como os campos "Pré TASK"); vem pronto quando o cliente anexou o
  // cartão de contribuinte ou a busca do CNPJ trouxe o regime, e senão é sugerido pela Receita.
  const ehRegime = c => /regime\s+tribut/i.test(c.label || '') || (/regime/i.test(c.label || '') && !/bens|casamento|uni[aã]o/i.test(c.label || ''));
  function campoRegime() { return [].concat(...secs2().map(s => s.campos)).find(ehRegime); }
  function regimeHtml() {
    const c = campoRegime(); if (!c) return '';
    if (C.pre.tipoBase === 'Central' && (C.e2 || C.direto)) return ''; // Central: o regime vai em cada filial (tabela de filiais)
    if (!C.e2 && !C.direto) return `<div class="ptf"><span>Regime Tributário do Estabelecimento</span><div class="ptro"><small>Libera quando o cliente enviar o Pré-Contrato</small></div></div>`;
    const de = C.v2[c.k] && C.v2[c.k + '__de'], ok = !!C.v2[c.k] && C.pre.regimeConf === C.v2[c.k];
    return campoHtml({ ...c, ...regimeRotuloOps(c, C.v2[c.k]), req: true, detalhe: '', full: false }, 'e2:' + c.k, prefixar(C.v2, 'e2:'), {}).replace('</label>', `<small class="ptauto" data-regnota>${de ? '✓ Preenchido ' + (/^informa/i.test(de) ? 'pelas ' : /^(receita|sefaz|consulta)/i.test(de) ? 'pela ' : 'pelo ') + esc(de) + '. Confira.' : ''}</small><button type="button" class="ptregok" data-regconf aria-pressed="${ok}">${ok ? '✓ Regime confirmado' : 'Confirmar regime'}</button></label>`);
  }
  // 1.12.10.044: Central: o regime tributário é de cada filial (cada CNPJ tem o seu). Sai o campo único da Base e entra uma
  // coluna na tabela de filiais, com o regime de cada CNPJ (Pré-Contrato para o CNPJ do cliente, senão a Receita Federal) e o
  // "Confirmar" de cada filial. Fica em f.regime / f.regimeDe / f.regimeConf. Simples continua com o campo único.
  const regFilOn = () => !!C && !!C.pre && C.pre.tipoBase === 'Central' && (C.e2 || C.direto) && !!campoRegime();
  function regOpReceita(ops, j) {
    if (!j) return '';
    const re = j.mei || j.simples ? /simples/i : /presumido/i.test(j.regime || '') ? /presumido/i : /real/i.test(j.regime || '') ? /\breal\b/i : null;
    return (re && ops.find(o => re.test(o))) || '';
  }
  const regOps = f => String(regimeRotuloOps(campoRegime(), f && f.regime).opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
  // Completa o regime das filiais que ainda não têm: o do Pré-Contrato para o CNPJ do cliente, senão o da consulta do CNPJ
  function regFilSugerir() {
    if (!regFilOn()) return;
    const c = campoRegime(), cc = dig(C.v2.cnpj || C.p.cnpj || '');
    C.pre.filiais.forEach((f, i) => {
      if (f.regime) return;
      const ops = regOps(f);
      if (C.v2[c.k] && ((cc && dig(f.cnpj) === cc) || (!cc && i === 0))) { f.regime = C.v2[c.k]; f.regimeDe = C.v2[c.k + '__de'] || 'Pré-Contrato'; if (C.pre.regimeConf && C.pre.regimeConf === f.regime) f.regimeConf = f.regime; return; }
      const v = regOpReceita(ops, f.info && dig(f.info.cnpj || f.cnpj) === dig(f.cnpj) ? f.info : null); if (v) { f.regime = v; f.regimeDe = 'Receita Federal'; }
    });
  }
  function regFilTd(f, i) {
    const ok = !!f.regime && f.regimeConf === f.regime;
    return `<td class="rg"><select data-ff="regime" aria-label="Regime Tributário da ${esc(f.cod)}"><option value="">Escolha</option>${regOps(f).map(o => `<option${o === f.regime ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>
      ${f.regime && f.regimeDe ? `<small class="ptauto">✓ ${esc(/^receita/i.test(f.regimeDe) ? 'Receita Federal' : String(f.regimeDe).replace(/^./, x => x.toUpperCase()))}. Confira.</small>` : ''}<button type="button" class="ptregok" data-fregconf aria-pressed="${ok}">${ok ? '✓ Confirmado' : 'Confirmar'}</button></td>`;
  }
  const regFilOk = () => !regFilOn() || C.pre.filiais.every(f => f.regime && f.regimeConf === f.regime);
  // 1.12.51: o vendedor confirma o regime aqui, mesmo quando veio de outra etapa (cartão, Receita, Pré-Contrato). Fica em
  // pre.regimeConf com o regime confirmado: se o regime mudar depois, pede de novo. Escolher o regime à mão já é confirmar
  const regAtual = () => { const c = campoRegime(), el = c && document.querySelector(`#ptCorpo [data-pk="${CSS.escape('e2:' + c.k)}"]`); return el ? el.value : (c ? C.v2[c.k] || '' : ''); };
  const regConfOk = () => !!regAtual() && C.pre.regimeConf === regAtual();
  // Rótulo fixo "Regime Tributário do Estabelecimento" e sem a opção MEI (o MEI está dentro do Simples Nacional).
  // Registro antigo com MEI já escolhido continua mostrando MEI até o vendedor trocar.
  const ehMei = o => /\bmei\b|microempreendedor/i.test(o);
  function regimeRotuloOps(c, val) {
    const ops = String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean).filter(o => !ehMei(o) || o === val);
    // Ordem na tela: Lucro Real, Lucro Presumido, Simples Nacional (o que mais houver vem depois)
    const ord = o => /\breal\b/i.test(o) ? 0 : /presumido/i.test(o) ? 1 : /simples/i.test(o) ? 2 : 3;
    ops.sort((a, b) => ord(a) - ord(b));
    return { label: 'Regime Tributário do Estabelecimento', opcoes: ops.join(', ') };
  }
  function ligarRegime(corpo) {
    const c = campoRegime(), el = c && corpo.querySelector(`[data-pk="${CSS.escape('e2:' + c.k)}"]`); if (!el) return;
    const n = el.parentElement.querySelector('[data-regnota]'), b = el.parentElement.querySelector('[data-regconf]');
    const pinta = () => { if (!b) return; const ok = regConfOk(); b.setAttribute('aria-pressed', String(ok)); b.textContent = ok ? '✓ Regime confirmado' : 'Confirmar regime'; if (ok) b.classList.remove('erro'); };
    el.addEventListener('change', () => { if (el._auto) { el._auto = false; pinta(); return; } if (n) n.textContent = ''; C.pre.regimeConf = el.value; pinta(); conferirFinal(); });
    if (b) b.addEventListener('click', () => { if (!el.value) { el.focus(); return; } C.pre.regimeConf = regConfOk() ? '' : el.value; pinta(); conferirFinal(); });
    if (!el.value) regimeDaReceita(el, n);
  }
  // Sem o regime (o cliente não anexou o cartão, ou contratos antigos): sugere pela Receita, pelo CNPJ da empresa
  async function regimeDaReceita(el, n) {
    if (el.tagName !== 'SELECT' || !window.cnpjInfo) return;
    const cnpj = [C.v2.cnpj, (C.pre.filiais[0] || {}).cnpj, C.leadCnpj, C.p.cnpj].find(x => dig(x).length === 14); if (!cnpj) return;
    let j = null; try { j = await window.cnpjInfo(dig(cnpj)); } catch (e) {}
    if (!j || !document.body.contains(el) || el.value) return;
    const re = j.mei || j.simples ? /simples/i : /presumido/i.test(j.regime) ? /presumido/i : /real/i.test(j.regime) ? /\breal\b/i : null;
    const o = re && [...el.options].find(o => re.test(o.text)); if (!o) return;
    el.value = o.value; el.classList.remove('erro', 'falta'); el._auto = true; el.dispatchEvent(new Event('change', { bubbles: true }));
    if (n) n.textContent = '✓ Sugerido pela Receita Federal · CNPJ ' + fmtCnpj(cnpj) + '. Confira.';
  }
  /* ---------- Pré-Contrato no Pré TASK: pesquisa do CNPJ (Receita) e da Inscrição estadual (SEFAZ) ---------- */
  // Como na página de dados do cliente: o CNPJ da empresa preenche os campos vazios da empresa e busca a IE; outro CNPJ
  // (contabilidade etc.) preenche os campos da mesma seção e sugere os sócios no nome do contador. Embaixo da IE ficam
  // "Consultar na SEFAZ" (copia o CNPJ e abre a consulta do Estado) e "Anexar cartão de contribuinte" (lê a IE no aparelho).
  const rotuloDe = el => ((el.closest('.ptf') || el.parentElement).querySelector('span')?.textContent || '').replace(/\*/g, '').trim().toLowerCase();
  const foneFmt = v => { const d = dig(v); return d.length >= 10 ? d.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : ''; };
  const cepFmt = v => { const d = dig(v); return d ? d.padStart(8, '0').replace(/^(\d{5})(\d{3})$/, '$1-$2') : ''; };
  const nomeBonito = n => String(n || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(D[aeo]s?|E)\s/g, m => m.toLowerCase());
  const CNPJ_E2 = {}, IE_E2 = {};
  const consultaE2 = d => CNPJ_E2[d] || (CNPJ_E2[d] = Promise.resolve(window.cnpjInfo ? window.cnpjInfo(d) : null).then(j => { if (!j) delete CNPJ_E2[d]; return j; }, () => { delete CNPJ_E2[d]; return null; }));
  const corpoAtual = () => document.getElementById('ptCorpo');
  const campoE2 = (root, k) => root && root.querySelector(`[data-pk="${CSS.escape('e2:' + k)}"]`);
  function campoIe(root) { return campoE2(root, 'ie') || [...((root && root.querySelectorAll('[data-e2] input[data-pk]')) || [])].find(i => /inscri[cç][aã]o estadual|^ie\b/.test(rotuloDe(i))); }
  const cnpjEmpresa = root => [(campoE2(root, 'cnpj') || {}).value, C.v2.cnpj, (C.pre.filiais[0] || {}).cnpj, C.leadCnpj, C.p.cnpj].find(x => dig(x).length === 14) || '';
  const ufEmpresa = root => String((campoE2(root, 'uf') || {}).value || C.v2.uf || (C.pre.filiais[0] || {}).uf || '').trim().toUpperCase().slice(0, 2);
  // Preenche um campo vazio (ou qualquer um, se forcar) e avisa o resto do Pré TASK
  function poe(inp, v, forcar) {
    if (!inp || !v || (String(inp.value || '').trim() && !forcar)) return false;
    if (inp.tagName === 'SELECT') { const o = [...inp.options].find(o => o.value && (o.value.toUpperCase() === String(v).toUpperCase() || o.text.toUpperCase() === String(v).toUpperCase())); if (!o) return false; inp.value = o.value; }
    else inp.value = v;
    inp.classList.remove('erro', 'falta'); inp.dispatchEvent(new Event(inp.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  }
  function sugerirSocios(inp, socios) {
    const lab = inp.closest('.ptf'); if (!lab) return; lab.querySelector('.ptsoc')?.remove();
    const nomes = (socios || []).map(s => s.nome || s).filter(Boolean).slice(0, 6); if (!nomes.length) return;
    const box = document.createElement('div'); box.className = 'ptsoc'; box.innerHTML = '<small>Sócios na Receita:</small>' + nomes.map(n => `<button type="button">${esc(nomeBonito(n))}</button>`).join('');
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); poe(inp, b.textContent, true); inp.focus(); });
    lab.appendChild(box);
  }
  async function pesquisarCnpjE2(el, msg, forcar) {
    const d = dig(el.value), aviso = (t, cls) => { if (msg) { msg.textContent = t || ''; msg.className = 'ptauto ptcnpjmsg' + (cls ? ' ' + cls : ''); } };
    if (d.length !== 14) { aviso(''); el._busca = ''; return; }
    if (!window.SefazIE.cnpjOk(d)) { aviso('CNPJ inválido. Confira os números.', 'erro'); el._busca = ''; return; }
    if (el._busca === d && !forcar) return; el._busca = d;
    aviso('Pesquisando na Receita…');
    const j = await consultaE2(d);
    if (!document.body.contains(el) || dig(el.value) !== d) return;
    if (!j) { aviso('Não foi possível pesquisar agora. Preencha à mão.', 'erro'); el._busca = ''; return; }
    const corpo = corpoAtual(), grid = el.closest('[data-e2]') || corpo, fone = foneFmt(j.telefone), cep = cepFmt(j.cep);
    let n = 0; const put = (inp, v) => { if (poe(inp, v, forcar)) n++; };
    if (el.dataset.pk === 'e2:cnpj') {
      [['razao', j.razao], ['fantasia', j.fantasia], ['cep', cep], ['logradouro', j.rua], ['numero', j.numero], ['complemento', j.complemento], ['bairro', j.bairro], ['cidade', j.municipio], ['uf', j.uf]].forEach(([k, v]) => put(campoE2(corpo, k), v));
      // Campos criados nos Parâmetros na seção da empresa: telefone e e-mail pelo nome
      grid.querySelectorAll('input[data-pk]').forEach(inp => { if (inp === el || /^e2:(razao|fantasia|cep|logradouro|numero|complemento|bairro|cidade|uf|ie)$/.test(inp.dataset.pk)) return; const t = rotuloDe(inp); if (/telefone|fone|whats/.test(t)) put(inp, fone); else if (/e-?mail/.test(t)) put(inp, j.email); });
      atualizarSefaz(corpo);
      ieE2(d, j.uf, forcar);
      const reg = campoRegime(), rel = reg && campoE2(corpo, reg.k); if (rel && !rel.value) regimeDaReceita(rel, rel.parentElement.querySelector('[data-regnota]'));
    } else {
      grid.querySelectorAll('input[data-pk],select[data-pk],textarea[data-pk]').forEach(inp => {
        if (inp === el) return; const t = rotuloDe(inp);
        if (/nome/.test(t) && /contador|respons/.test(t) && !/cpf|crc/.test(t)) { sugerirSocios(inp, j.socios); return; }
        if (/contador|cpf|crc|respons|cnpj/.test(t)) return;
        let v = '';
        if (/fantasia/.test(t)) v = j.fantasia; else if (/raz[aã]o|nome|empresa/.test(t)) v = j.razao;
        else if (inp.type === 'email' || /e-?mail/.test(t)) v = j.email; else if (/telefone|whats|fone/.test(t)) v = fone;
        else if (/\bcep\b/.test(t)) v = cep; else if (/bairro/.test(t)) v = j.bairro; else if (/cidade|munic/.test(t)) v = j.municipio;
        else if (/^(estado|uf)\b/.test(t)) v = j.uf; else if (/endere|logradouro|rua/.test(t)) v = [j.rua, j.numero].filter(Boolean).join(', ');
        put(inp, v);
      });
    }
    const sit = j.situacao && !/ativa/i.test(j.situacao) ? ' Atenção: situação ' + j.situacao.toUpperCase() + ' na Receita.' : '';
    aviso((n ? '✓ Preenchido pela Receita Federal: ' + j.razao + '. Confira.' : 'Encontrado na Receita: ' + j.razao + '.') + sit, sit ? 'erro' : 'ok');
  }
  // Inscrição estadual pela base pública (CNPJ.ws). Pode demorar: tenta de novo em segundo plano; preenche se o campo ainda estiver vazio.
  function notaIe(t, cls) { const m = corpoAtual()?.querySelector('.ptiemsg'); if (m) { m.textContent = t || ''; m.className = 'ptauto ptiemsg' + (cls ? ' ' + cls : ''); } }
  async function ieE2(d, uf, forcar) {
    const inp = campoIe(corpoAtual()); if (!inp || (inp.value.trim() && !forcar)) return;
    notaIe('Buscando a inscrição estadual na Receita…');
    const vivo = () => !!C && dig(cnpjEmpresa(corpoAtual())) === d;
    const ie = await (IE_E2[d] || (IE_E2[d] = window.SefazIE.ieDaReceita(d, uf, vivo).then(r => { if (r == null) delete IE_E2[d]; return r; })));
    if (!vivo()) return;
    const atual = campoIe(corpoAtual()); if (!atual) return;
    if (ie && poe(atual, ie, forcar)) { notaIe('✓ Inscrição estadual ' + ie + ' preenchida pela Receita. Confira.', 'ok'); return; }
    if (ie) { notaIe(''); return; }
    if (!atual.value.trim()) notaIe(ie === '' ? 'A Receita não traz a inscrição estadual deste CNPJ. Consulte na SEFAZ.' : 'Não deu para buscar a inscrição estadual agora. Consulte na SEFAZ.');
  }
  function atualizarSefaz(corpo) {
    const bt = corpo && corpo.querySelector('[data-sefaz]'); if (!bt) return;
    const uf = ufEmpresa(corpo); bt.querySelector('span').textContent = 'Consultar na SEFAZ' + (window.SefazIE.SINTEGRA[uf] ? ' (' + uf + ')' : '');
  }
  const REGIME_RE = { mei: /simples/i, simples: /simples/i, presumido: /presumido/i, real: /\breal\b/i };
  async function lerCartaoE2(file, inp) {
    const corpo = corpoAtual(), c = dig(cnpjEmpresa(corpo));
    notaIe('Lendo o cartão…');
    const r = await window.SefazIE.lerCartao(file, c, t => notaIe(t));
    if (!document.body.contains(inp)) return;
    if (r.outroCnpj) { notaIe('Este documento é de outro CNPJ (' + fmtCnpj(r.cnpjs[0]) + '). Confira se anexou o cartão certo.', 'erro'); return; }
    const alerta = /baixad|suspens|cancelad|inapt|nul|nao habilitad/.test(r.situacao) ? ' Atenção: a situação no cartão consta como ' + r.situacao.toUpperCase() + '.' : '';
    if (r.ie || r.isento) {
      poe(inp, r.isento ? 'ISENTO' : r.ie, true);
      const reg = r.regime && campoRegime(), rel = reg && campoE2(corpo, reg.k);
      if (rel && rel.tagName === 'SELECT' && !rel.value) { const o = [...rel.options].find(o => REGIME_RE[r.regime].test(o.text)); if (o) { rel._auto = true; poe(rel, o.value); const n = rel.parentElement.querySelector('[data-regnota]'); if (n) n.textContent = '✓ Preenchido pelo cartão de contribuinte. Confira.'; } }
      notaIe((r.doNome ? 'Preenchido pelo número que está no nome do arquivo: inscrição estadual ' : '✓ Preenchido pelo cartão: inscrição estadual ') + inp.value + '. Confira.' + alerta, alerta ? 'erro' : 'ok'); return;
    }
    if (r.falhou) notaIe('Não conseguimos ler o arquivo. Digite a inscrição estadual.', 'erro');
    else if (!r.tipo) notaIe('Não deu para ler este tipo de arquivo. Digite a inscrição estadual.' + alerta, 'erro');
    else notaIe('Não encontramos a inscrição estadual neste arquivo' + (r.ocr ? ' (a imagem pode estar pouco nítida)' : '') + '. Digite à mão.' + alerta, 'erro');
  }
  // Texto logo abaixo do CNPJ: não há botão de pesquisa, a consulta à Receita é automática ao digitar
  const dicaCnpj = el => el.closest('[data-e2]') ? 'Digite CNPJ para pesquisa automática' : '';
  /* ---------- Contatos já informados: sugestão embaixo do nome do contato (Financeiro, Contato técnico etc.) ---------- */
  // Fontes: os outros blocos do Pré TASK/Pré-Contrato (responsável legal, contador, contato técnico...), o contato da proposta
  // e os contatos do lead/ficha do cliente no CRM. Tocar num contato preenche o nome, o telefone e os e-mails do bloco.
  // 1.12.52: também "Responsável …" sem a palavra nome (ex.: Responsável no posto (custos de ativação do Baratão), Responsável por promoções…)
  const nomePessoa = t => (/\bnome\b/.test(t) && !/empresa|fantasia|raz[aã]o|posto|filial|central|bandeira|banco|fantasia|social|m[aã]e|pai\b/.test(t))
    || (/^respons[aá]vel\b/.test(t) && !/telefone|whats|celular|\bfone\b|e-?mail|cpf|cargo|legal\b/.test(t));
  const nomeComEmail = (c, v) => (!c.tipo || c.tipo === 'texto') && typeof v === 'string' && /[@.]/.test(v) && nomePessoa(String(c.label || '').toLowerCase());
  const ehFone = i => i.dataset.tipo === 'telefone' || /telefone|whats|celular|\bfone\b/.test(rotuloDe(i));
  const ehEmail = i => i.type === 'email' || i.dataset.tipo === 'email' || /e-?mail/.test(rotuloDe(i));
  const tituloGrid = g => { const sec = g.closest('.ptsec'), h = sec?.querySelector('h5'), fp = sec && +sec.dataset.ptfp > 0 ? ' #' + sec.dataset.ptfp : ''; return h ? String(h.childNodes[0]?.textContent || h.textContent).trim() + fp : ''; }; // F2 em diante: grupo próprio (Contábil e Financeiro por filial)
  const curtoSec = t => /cont[aá]bil|contador/i.test(t) ? 'Contador' : /respons[aá]vel legal/i.test(t) ? 'Responsável legal' : /t[eé]cnico/i.test(t) ? 'Contato técnico' : /financ/i.test(t) ? 'Financeiro' : /\btef\b|\bpix\b/i.test(t) && /contato/i.test(t) ? 'TEF / PIX' : t.length > 24 ? t.slice(0, 22) + '…' : t;
  const capNome = n => /[a-zà-ú]/.test(n) ? n : nomeBonito(n);
  function contatosConhecidos(corpo, fora) {
    const lista = [], add = (nome, fone, email, origem) => {
      nome = String(nome || '').replace(/\s+/g, ' ').trim(); if (!nome || /[@.]/.test(nome) || ehContabCentral(nome)) return; // 1.12.11.008: nome com @ ou ponto (e-mail) não é sugerido // "Contabilidade mesma da Central" não é um contato
      const k = nome.toLowerCase(), ja = lista.find(x => x.k === k), fd = dig(fone).replace(/^55(?=\d{10,11}$)/, ''), em = String(email || '').trim().toLowerCase();
      if (ja) { if (!ja.fone && fd.length >= 10) ja.fone = fd; if (!ja.email && em) ja.email = em; return; }
      lista.push({ k, nome: capNome(nome), fone: fd.length >= 10 ? fd : '', email: em, origem });
    };
    // Um bloco pode estar dividido em duas telas (campos do cliente no Pré-Contrato, campos "Pré TASK" na seção própria): junta pelo título
    const grupos = new Map(), tf = fora ? tituloGrid(fora) : null;
    corpo.querySelectorAll('.ptgrid').forEach(g => { const t = tituloGrid(g); if (g === fora || (tf && t === tf)) return; grupos.set(t, (grupos.get(t) || []).concat([...g.querySelectorAll('input[data-pk]')])); });
    grupos.forEach((ins, t) => {
      const nomes = ins.filter(i => nomePessoa(rotuloDe(i)) && i.value.trim()); if (!nomes.length) return;
      const fone = (ins.find(i => ehFone(i) && dig(i.value).length >= 10) || {}).value, email = (ins.find(i => ehEmail(i) && i.value.includes('@')) || {}).value;
      nomes.forEach((n, j) => add(n.value, j ? '' : fone, j ? '' : email, curtoSec(t)));
    });
    if (C.p && C.p.contato) add(C.p.contato, C.p.waCli || C.p.fone, C.p.email, 'Proposta');
    try { if (window.crmContatosDe) window.crmContatosDe(cnpjEmpresa(corpo), C.p && C.p.cliente).forEach(x => add(x.nome, x.fone, x.email, 'CRM' + (x.cargo ? ' · ' + x.cargo : ''))); } catch (e) {}
    return lista;
  }
  function desenharContatos(corpo) {
    // Blocos do Pré-Contrato e dos Parâmetros Pré TASK (ex.: Contato Cliente: TEF / PIX) que têm nome + telefone ou e-mail
    corpo.querySelectorAll('.ptgrid').forEach(g => {
      // o primeiro nome de contato que está à mostra (no bloco de bandeira ou de APP de terceiros há vários, um por opção)
      const ins = [...g.querySelectorAll('input[data-pk]')], cand = ins.filter(i => nomePessoa(rotuloDe(i)) && !/contador/.test(rotuloDe(i))), nome = cand.find(i => !oculto(i, corpo)) || cand[0];
      const irmaos = [...corpo.querySelectorAll('.ptgrid')].filter(x => x === g || tituloGrid(x) === tituloGrid(g)).flatMap(x => [...x.querySelectorAll('input[data-pk]')]);
      if (!nome || !irmaos.some(i => i !== nome && (ehFone(i) || ehEmail(i)))) return;
      // Contato que depende de um Sim/Não (ex.: "Vai gerar boletos pelo Argo?"): a sugestão só aparece depois do Sim, junto com os campos
      if (oculto(nome, corpo)) { const b = g.querySelector(':scope > .ptctt'); if (b) b.remove(); return; }
      // A lista fica numa linha inteira da grade, logo depois do último campo de contato (nome, telefone, e-mail) do bloco:
      // dentro do campo do nome ela esticava a linha e empurrava os outros campos, deixando buracos
      const lab = nome.closest('.ptf'); let box = g.querySelector(':scope > .ptctt');
      const ult = ins.filter(i => i === nome || ehFone(i) || ehEmail(i)).map(i => i.closest('.ptgrid > *')).filter(Boolean).pop() || lab;
      const cs = contatosConhecidos(corpo, g).filter(c => c.k !== nome.value.trim().toLowerCase());
      if (!cs.length) { if (box) box.remove(); return; }
      if (!box) {
        box = document.createElement('div'); box.className = 'ptsoc ptctt full';
        box.addEventListener('click', e => {
          const b = e.target.closest('button'); if (!b) return; e.preventDefault();
          const c = box._cs[+b.dataset.i]; if (!c) return;
          poe(nome, c.nome, true);
          const t = tituloGrid(g), todos = [...corpo.querySelectorAll('.ptgrid')].filter(x => x === g || tituloGrid(x) === t).flatMap(x => [...x.querySelectorAll('input[data-pk]')]);
          // Telefone e e-mails passam a ser os desta pessoa: o que ela não tem fica em branco (não sobra o dado do contato anterior)
          const troca = (i, v) => { if (i.readOnly) return; if (v) { poe(i, v, true); return; } if (!i.value) return; i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); };
          todos.forEach(i => { if (i === nome || oculto(i, corpo)) return; if (ehFone(i)) troca(i, c.fone && foneFmt(c.fone)); else if (ehEmail(i)) troca(i, c.email); });
          desenharContatos(corpo);
        });
      }
      if (box.previousElementSibling !== ult) ult.after(box);
      box._cs = cs;
      box.innerHTML = '<small>Contatos já informados (toque para preencher):</small>' + cs.slice(0, 8).map((c, i) => { const det = [c.origem, c.fone && foneFmt(c.fone), c.email].filter(Boolean).join(' · '); return `<button type="button" data-i="${i}" title="${esc(c.nome + ' · ' + det)}"><b>${esc(c.nome)}</b><small>${esc(det)}</small></button>`; }).join('');
    });
  }
  function ligarContatos(corpo) {
    desenharContatos(corpo);
    let t = 0; const redesenha = ev => { if (ev.target.closest && ev.target.closest('.ptctt')) return; clearTimeout(t); t = setTimeout(() => desenharContatos(corpo), 50); };
    corpo.addEventListener('change', redesenha); corpo.addEventListener('pt-mudou', redesenha); // pt-mudou: toque no Sim/Não
  }
  // Bloco com mais de um e-mail (ex.: boleto e nota fiscal): "Usar o mesmo e-mail para nota fiscal" copia o primeiro e acompanha as mudanças
  function ligarMesmoEmail(corpo) {
    const grupos = new Map();
    corpo.querySelectorAll('[data-e2]').forEach(g => { const t = tituloGrid(g); grupos.set(t, (grupos.get(t) || []).concat([...g.querySelectorAll('input[data-pk]')].filter(ehEmail))); });
    grupos.forEach(ems => ems.slice(1).forEach(el => {
      const base = ems[0], lab = el.closest('.ptf'); if (!lab || lab.querySelector('.ptmesmo') || lab.hidden) return;
      // Boleto + nota fiscal: um campo só, com as duas finalidades no rótulo; o valor vai também para o campo da nota
      // (se o registro já tem e-mails diferentes, os dois continuam aparecendo para não perder nada)
      if (/boleto|cobran|financ/.test(rotuloDe(base)) && /nota|\bnf\b|fiscal/.test(rotuloDe(el)) && (!el.value || el.value === base.value)) {
        lab.hidden = true; lab.style.display = 'none';
        const sp = (base.closest('.ptf') || base.parentElement).querySelector('span'), tx = sp && [...sp.childNodes].find(x => x.nodeType === 3 && x.textContent.trim());
        if (tx) tx.textContent = 'E-mail para boleto e nota fiscal' + (/\s$/.test(tx.textContent) ? ' ' : '');
        const copia = () => { if (el.value !== base.value) { el.value = base.value; el.classList.remove('erro', 'falta'); el.dispatchEvent(new Event('input', { bubbles: true })); } };
        base.addEventListener('input', copia); base.addEventListener('change', copia); copia();
        return;
      }
      const resto = rotuloDe(el).replace(/e-?mail/i, '').replace(/^\s*(para|da|de|do)\s+/i, '').trim();
      const box = document.createElement('label'); box.className = 'ptmesmo';
      box.innerHTML = `<input type="checkbox"> <span>Usar o mesmo e-mail ${resto ? 'para ' + esc(resto) : 'de cima'}</span>`;
      el.after(box);
      const cb = box.querySelector('input');
      const sync = () => { if (!cb.checked) { el.readOnly = false; return; } if (el.value !== base.value) { el.value = base.value; el.classList.remove('erro', 'falta'); el.dispatchEvent(new Event('input', { bubbles: true })); } el.readOnly = true; };
      cb.addEventListener('change', () => { if (!cb.checked) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } sync(); if (!cb.checked) el.focus(); });
      base.addEventListener('input', sync);
      if (el.value && el.value === base.value) { cb.checked = true; sync(); }
    }));
  }
  function ligarSefaz(corpo) {
    if (!window.SefazIE) return;
    corpo.querySelectorAll('[data-e2] input[data-tipo="cnpj"]').forEach(el => {
      const msg = document.createElement('small'); msg.className = 'ptauto ptcnpjmsg'; msg.setAttribute('role', 'status'); el.after(msg);
      const dica = dicaCnpj(el); if (dica) { const h = document.createElement('small'); h.className = 'ptauto ptcnpjdica'; h.textContent = dica; el.after(h); }
      const vai = forcar => { const d = dig(el.value).slice(0, 14); if (d.length === 14 && el.value !== fmtCnpj(d)) el.value = fmtCnpj(d); pesquisarCnpjE2(el, msg, forcar); };
      el.addEventListener('input', () => vai(false));
      el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); vai(true); } });
    });
    const ie = campoIe(corpo), lab = ie && ie.closest('.ptf');
    if (lab) {
      const box = document.createElement('div'); box.className = 'anpacao ptsefaz';
      box.innerHTML = `<button type="button" data-sefaz><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg><span>Consultar na SEFAZ</span></button><button type="button" data-cartao><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M16.5 6.5v10a4.5 4.5 0 0 1-9 0V5a3 3 0 0 1 6 0v10.5a1.5 1.5 0 0 1-3 0V6.5H9v9a3 3 0 0 0 6 0V5a4.5 4.5 0 0 0-9 0v11.5a6 6 0 0 0 12 0v-10Z"/></svg><span>Anexar cartão de contribuinte</span></button>`;
      const nota = document.createElement('small'); nota.className = 'ptauto ptiemsg'; nota.setAttribute('role', 'status');
      const arq = document.createElement('input'); arq.type = 'file'; arq.hidden = true; arq.accept = '.pdf,image/*,.html,.htm,.mht,.mhtml,.txt';
      lab.append(box, nota); lab.after(arq);
      box.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; e.preventDefault(); e.stopPropagation();
        if (b.dataset.cartao !== undefined) { arq.value = ''; arq.click(); return; }
        // Copia o CNPJ ainda dentro do toque, antes da aba da SEFAZ abrir (depois disso o navegador bloqueia a área de transferência)
        const c = dig(cnpjEmpresa(corpo)), url = window.SefazIE.urlUf(ufEmpresa(corpo));
        if (c.length === 14) {
          const ok = window.SefazIE.copiar(c), certo = () => notaIe('CNPJ ' + fmtCnpj(c) + ' copiado. No site, cole no campo do CNPJ (Ctrl+V ou segure e Colar). Depois anexe aqui o cartão (PDF ou print) para preencher a IE.', 'ok');
          if (ok) certo(); else notaIe('Não deu para copiar sozinho. CNPJ para colar: ' + c + '.');
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).then(certo, () => {});
        } else notaIe('Informe o CNPJ da empresa para ele ir copiado para o site da SEFAZ.', 'erro');
        window.open(url, '_blank', 'noopener');
      });
      const pegou = () => { const f = arq.files && arq.files[0]; if (f) { arq.value = ''; lerCartaoE2(f, ie); } };
      arq.addEventListener('change', pegou);
      ['dragenter', 'dragover'].forEach(ev => box.addEventListener(ev, e => { e.preventDefault(); box.classList.add('sobre'); }));
      ['dragleave', 'drop'].forEach(ev => box.addEventListener(ev, e => { e.preventDefault(); box.classList.remove('sobre'); }));
      box.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) lerCartaoE2(f, ie); });
      atualizarSefaz(corpo);
      const ufIn = campoE2(corpo, 'uf'); if (ufIn) ufIn.addEventListener('input', () => atualizarSefaz(corpo));
    }
    // CRC: não há busca automática; link para a consulta oficial do CFC, com o nome do contador já copiado
    corpo.querySelectorAll('[data-e2] input[data-pk]').forEach(inp => {
      if (!/^crc\b/.test(rotuloDe(inp))) return;
      const a = document.createElement('a'); a.className = 'ptcfc'; a.href = 'https://www3.cfc.org.br/spw/ConsultaNacionalCFC/'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Consultar no CFC ↗';
      // Copia o CPF do contador (a consulta do CFC aceita CPF); sem CPF, copia o nome
      const h = document.createElement('small'), DICA = 'Ao tocar, o CPF do contador vai copiado: no site do CFC, cole no campo do CPF e traga o número do registro para cá.';
      h.className = 'ptauto'; h.textContent = DICA;
      a.addEventListener('click', () => {
        const xs = [...(inp.closest('[data-e2]') || corpo).querySelectorAll('input[data-pk]')], t = x => rotuloDe(x);
        const cpf = dig((xs.find(x => /cpf/.test(t(x)) && /contador|respons/.test(t(x))) || xs.find(x => x.dataset.tipo === 'cpf') || {}).value);
        const nome = (xs.find(x => /nome/.test(t(x)) && /contador|respons/.test(t(x))) || {}).value;
        if (cpf.length === 11) { window.SefazIE.copiar(cpf); h.className = 'ptauto ok'; h.textContent = 'CPF ' + cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') + ' copiado. No site do CFC, cole no campo do CPF e traga o número do registro para cá.'; }
        else if (nome && nome.trim()) { window.SefazIE.copiar(nome.trim()); h.className = 'ptauto'; h.textContent = 'Sem o CPF do contador: copiamos o nome. No site do CFC, busque pelo nome e traga o número do registro para cá.'; }
        else { h.className = 'ptauto erro'; h.textContent = 'Preencha o CPF do contador para ele ir copiado para o site do CFC.'; }
      });
      inp.after(a, h);
    });
    // Cadastro direto: o CNPJ da empresa já vem da Implantação. Ao abrir, completa o que faltar (uma vez por CNPJ)
    const el = campoE2(corpo, 'cnpj');
    if ((C.direto || (C.semPre && !C.v2.logradouro)) && el && window.SefazIE.cnpjOk(el.value) && C.e2Pesq !== dig(el.value)) { C.e2Pesq = dig(el.value); pesquisarCnpjE2(el, el.parentElement.querySelector('.ptcnpjmsg'), false); }
  }
  function painelBase(anexos) {
    const P = C.pre, central = P.tipoBase === 'Central', simples = P.tipoBase === 'Simples';
    regFilSugerir();
    const f100 = central && pedeF100() && P.f100 ? P.filiais.find(f => f.cod === P.f100) : null;
    const tabela = (P.tipoBase ? `<div class="ptscroll"><table class="ptfil"><thead><tr><th>Filial</th><th>Tipo <b>*</b></th>${central ? '<th>Com ou Sem PDV <b>*</b></th>' : ''}<th>CNPJ <b>*</b></th>${regFilOn() ? '<th>Regime Tributário <b>*</b></th>' : ''}<th>Razão social</th><th>Cidade</th>${central && pedeF100() ? '<th>F100 <b>*</b></th>' : ''}</tr></thead><tbody>${P.filiais.map((f, i) => linhaFil(f, i, central)).join('')}</tbody></table></div>` : '');
    return painel('base', 'Implantação', '', `<div class="ptsec"><h5>Base</h5><div class="ptgrid">
      <div class="ptf"><span>Tipo de Base <b>*</b></span>${seg('tipoBase', ['Simples', 'Central'], P.tipoBase)}</div>
      <div class="ptf"><span>Inclusão <b>*</b></span>${seg('inclusao', ['Base Nova', 'Filial Nova em Central'], P.inclusao).replace('data-v="Filial Nova em Central"', P.tipoBase === 'Central' ? 'data-v="Filial Nova em Central"' : 'data-v="Filial Nova em Central" disabled title="Só com Tipo de Base Central"')}${P.tipoBase !== 'Central' ? '<small class="ptauto">Filial Nova em Central só com Tipo de Base Central</small>' : ''}</div>
      <div class="ptf"><span>Cliente Potencial + de 5 Unidades <b>*</b></span>${seg('potencial', ['Sim', 'Não'], P.potencial)}</div>
      ${regimeHtml()}
      ${P.inclusao === 'Filial Nova em Central' ? centralHtml(P) : ''}
    </div></div>
    ${blocosBase().map(b => `<div class="ptsec"${b.band ? ' data-ptband' : ''}><h5>${esc(b.titulo)}</h5><div class="ptgrid">${camposHtml(b.campos, '', C.v, C.anx)}</div></div>`).join('')}
    ${central || simples ? `<div class="ptsec"><h5>${central ? 'Central' : 'Posto simples'}${f100 ? `<small>F100 = ${esc(f100.cod)}${f100.cidade ? ' · ' + esc(f100.cidade) : ''}</small>` : ''}</h5><div class="ptgrid">
      ${central ? `<label class="ptf"><span>Nome da Central <b>*</b></span><input data-hk="nome" value="${esc(P.nome || '')}"></label>
      <label class="ptf"><span>Quantidade de Filiais <b>*</b></span><input type="number" min="1" max="60" data-hk="qtd" value="${P.filiais.length || ''}"></label>` : ''}
      ${C.direto && window.anpPesquisa ? `<div class="ptf full ptanp"><span class="anpacao"><button type="button" data-ptanp><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>Pesquisar Cliente ANP</button><small>${central ? 'preenche a primeira filial sem CNPJ, ou acrescenta uma filial' : 'quando não souber o CNPJ'}</small></span><div id="ptAnpBusca" hidden></div></div>` : ''}
      <div class="ptf full"><span>${central ? 'Filiais' : 'Unidade'}</span>${tabela}
        <p class="ptnote">${central ? 'A razão social e a cidade vêm da consulta do CNPJ e podem ser corrigidas.' + (pedeF100() ? ' Marque qual filial é a F100: ela aparece no topo e no card do TASK.' : ' Filial Nova em Central: não precisa marcar a F100, ela já é a da Central que recebe a filial.') : 'A razão social e a cidade vêm da consulta do CNPJ e podem ser corrigidas.'}</p></div>
      ${central ? '' : `<label class="ptf"><span>Nome do Posto <b>*</b></span><input data-hk="nome" value="${esc(P.nome || '')}"></label>`}
    </div></div>` : '<p class="ptnote">Escolha o Tipo de Base para informar o posto ou as filiais.</p>'}
    ${anexos || ''}${pistaHtml()}`);
  }
  // 1.12.14.012: Pista (concentrador, tanques, bombas e bicos, combustíveis), em pista.js. Não obrigatória ("Configurar Pista?").
  // Por filial na Central (f0__pista, f1__pista…), numa chave só (pista) no Posto simples
  const pistaPorFil = () => !!C && C.pre.tipoBase === 'Central' && C.pre.filiais.length > 0;
  const pistaChaves = () => pistaPorFil() ? C.pre.filiais.map((f, j) => ({ key: 'f' + j + '__pista', j, cod: f.cod || 'F' + (j + 1), f })) : [{ key: 'pista', j: null, cod: '', f: C.pre.filiais[0] || null }];
  // Bandeira do posto, só para consulta: a resposta de "Qual Bandeira" do item Integração (a da filial, na Central).
  // "Posto é bandeirado?" com Não e sem bandeira escolhida: Bandeira branca
  function pistaBandeira(pf) {
    try {
      const cs = camposBand(), sn = cs.find(c => c.tipo === 'simnao'), qual = cs.find(c => c.tipo === 'opcoes' || c.tipo === 'multicond') || cs.find(c => c.tipo === 'texto' && /^\s*(qual\s+(a\s+)?)?bandeira\b/i.test(c.label || ''));
      const lerV = k => { const x = C.v[pf + k]; return x != null && String(x).trim() ? String(x).trim() : String(C.v[k] || '').trim(); };
      const q = qual ? lerV(qual.k).replace(/^outr[oa]s?:\s*/i, '') : '';
      return q || (sn && lerV(sn.k) === 'Não' ? 'Bandeira branca' : '');
    } catch (e) { return ''; }
  }
  function pistaHtml() {
    if (!window.SgPista) return '';
    const ks = pistaChaves(), at = Math.min(C.filAtiva, Math.max(0, C.pre.filiais.length - 1)), por = pistaPorFil();
    return window.SgPista.datalist() + (por && ks.length > 1 ? barraFil(C.pre.filiais, at) : '') + ks.map(x => window.SgPista.secao({ key: x.key, titulo: 'Pista',
      sub: por ? [x.f.cod, x.f.razao].filter(Boolean).join(' · ') : '', val: C.v[x.key], band: pistaBandeira(por ? 'f' + x.j + '__' : ''),
      attrs: por ? ` data-ptfp="${x.j}"${x.j === at ? '' : ' hidden'}` : '' })).join('');
  }
  function colherPista() {
    const corpo = document.getElementById('ptCorpo'); if (!corpo || !window.SgPista) return;
    pistaChaves().forEach(x => { const o = window.SgPista.ler(corpo, x.key); if (o) C.v[x.key] = o; });
  }
  // Central com valores por CNPJ (1.12.10.034): o que cada filial paga, como veio da proposta, e como a mensalidade é cobrada
  function valoresCnpjHtml(p) {
    const c = p && p.dados && p.dados.central, vs = c && c.porCnpj && Array.isArray(c.valores) ? c.valores.filter(v => v && v.cod) : [];
    if (!vs.length) return '';
    const soma = k => vs.reduce((a, v) => a + (Number(v[k]) || 0), 0);
    const ti = vs.some(v => v.imp);
    return `<div class="ptsec"><h5>Valores por CNPJ</h5><div class="ptgrid"><div class="ptf full"><div class="ptvcnpj"><table><thead><tr><th>Filial</th><th>CNPJ · Razão social</th><th class="r">Licenças</th><th class="r">Mensalidade</th>${ti ? '<th class="r">Implantação</th>' : ''}</tr></thead><tbody>`
      + vs.map(v => `<tr><td><b>${esc(v.cod)}</b>${v.tipo ? ' · ' + esc(v.tipo) : ''}</td><td>${esc(v.cnpj || 'CNPJ a preencher')}${v.razao || v.cidade ? `<small>${esc([v.razao, v.cidade].filter(Boolean).join(' · '))}</small>` : ''}</td><td class="r">${brl(v.lic)}</td><td class="r">${brl(v.men)}/mês</td>${ti ? `<td class="r">${!v.imp ? '' : v.imp.mesma ? brl(0) : v.imp.mod === 'Remota' ? 'Sem custo' : v.imp.mod === 'Combustível' ? 'Só combustível' : brl(v.imp.valor)}</td>` : ''}</tr>`).join('')
      + `</tbody><tfoot><tr><td colspan="2">Total da Central</td><td class="r">${brl(soma('lic'))}</td><td class="r">${brl(soma('men'))}/mês</td>${ti ? `<td class="r">${brl(vs.reduce((a, v) => a + (v.imp && !v.imp.mesma && v.imp.mod === 'Presencial' ? Number(v.imp.valor) || 0 : 0), 0))}</td>` : ''}</tr></tfoot></table></div></div>
      <div class="ptf full"><span>Cobrança da mensalidade</span><div class="ptro">${c.cobranca === 'f1' ? 'Tudo no CNPJ da F1, com a mensalidade total da Central' : 'Um boleto e uma nota fiscal por CNPJ, cada um com a mensalidade da sua unidade'}</div></div></div></div>`;
  }
  // Central com filiais em cidades diferentes (1.12.10.042): modalidade, km e deslocamento de cada filial, como veio da proposta
  function impFilialHtml(p) {
    const r = p && p.dados && p.dados.central && p.dados.central.impRes, its = r && Array.isArray(r.itens) ? r.itens : [];
    if (!its.length) return '';
    const km = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }), rot = { Presencial: 'Presencial', Remota: 'Remota', 'Combustível': 'Só combustível' };
    const val = x => x.mesma ? 'Mesma viagem da ' + esc(x.mesma) : x.mod === 'Remota' ? 'Sem custo' : x.mod === 'Combustível' ? 'Só combustível' : brl(x.valor);
    return `<div class="ptsec"><h5>Implantação por filial${r.modo === 'rota' ? ' · rota única' : ''}</h5><div class="ptgrid"><div class="ptf full"><div class="ptvcnpj"><table><thead><tr><th>Filial</th><th>Cidade</th><th>Modalidade</th><th class="r">Km</th><th class="r">Deslocamento</th></tr></thead><tbody>`
      + its.map(x => `<tr><td><b>${esc(x.cod)}</b>${x.tipo ? ' · ' + esc(x.tipo) : ''}</td><td>${esc(x.cidade || '')}</td><td>${esc(rot[x.mod] || x.mod || '')}</td><td class="r">${x.mesma || x.mod === 'Remota' ? '—' : km(x.km) + ' km'}</td><td class="r">${val(x)}</td></tr>`).join('')
      + `</tbody><tfoot><tr><td colspan="3">Total da implantação</td><td class="r">${km(r.km)} km</td><td class="r">${brl(r.total)}</td></tr></tfoot></table></div></div></div></div>`;
  }
  // 1.12.15.004: Resumo financeiro Revenda e Resumo financeiro Argo, cada um com o que cobra (item, forma e valor).
  // Revenda: licenças "Cobrado por: Revenda" e, se for o caso, o deslocamento. Argo: o resto das licenças, a mensalidade e o deslocamento.
  // 1.12.15.005: licenças em detalhe (item, quantidade, valor unitário, desconto e subtotal), com as mesmas contas da proposta
  const nm = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const qtd = q => { const t = String(q ?? '').trim(); return t === '' || t === '?' ? null : nm(t); };
  function licItem(r, $) {
    const q = qtd(r.qty), un = nm(r.price), integ = q === null ? 0 : q * un, temp = r.isento && nm(r.diasIsento) > 0;
    let desc = 0;
    if (!(r.isento && !temp) && integ > 0 && /licen[cç]a\s+(do\s+)?sistema\s+argo/i.test(String(r.desc || ''))) {
      if (r.novoPreco != null && String(r.novoPreco).trim() !== '') desc = Math.max(0, Math.min(integ, (un - nm(r.novoPreco)) * (q || 0)));
      else if (nm(r.descVal) > 0) desc = Math.min(integ, r.descTipo === 'pct' ? integ * nm(r.descVal) / 100 : nm(r.descVal));
    }
    const tot = r.isento && !temp ? 0 : Math.max(0, integ - desc);
    const fil = Array.isArray(r.fil) && r.fil.length ? ' (' + r.fil.join(', ') + ')' : '';
    const det = q === null ? `${$(un)} por unidade, quantidade a definir` : `${q.toLocaleString('pt-BR')} × ${$(un)}` + (desc > 0 ? ` · desconto de ${$(desc)}` : '');
    const val = r.isento && !temp ? 'Isento' : q === null ? '—' : $(tot);
    return `<div><span class="n">${esc(String(r.desc).trim() + fil)}<small>${esc(det)}</small></span><span class="q">${desc > 0 ? `<s>${esc($(integ))}</s>` : ''}${esc(val)}</span></div>`;
  }
  const licItens = (rows, $) => rows.length ? `<div class="its">${rows.map(r => licItem(r, $)).join('')}</div>` : '';
  function resumoFinHtml(p) {
    const PG = window.sgPagamento; if (!PG) return '';
    const pg = (p.dados || {}).pagamento, P = PG.normalizar(pg), t = PG.tDe(p), D = PG.partes(P, t), $ = PG.brl;
    const li = (rot, como, extra, v, sv) => `<li><div class="d">${esc(rot)}<small>${esc(como)}</small>${extra ? `<em>${esc(extra)}</em>` : ''}</div><div class="v"><strong>${esc(v)}</strong>${sv ? `<small>${esc(sv)}</small>` : ''}</div></li>`;
    const comb = t.implantacao === 'Combustível', desV = comb ? 'Só combustível' : $(t.totDes), desSv = comb ? '' : 'aprox., só o km';
    const licRows = (Array.isArray((p.dados || {}).lic) ? p.dados.lic : []).filter(r => r && !r.oculto && String(r.desc || '').trim());
    const liLic = (como, v, sv, rows) => `<li class="ptfl"><div class="cab"><div class="d">Licenças<small>${esc(como)}</small></div><div class="v"><strong>${esc(v)}</strong>${sv ? `<small>${esc(sv)}</small>` : ''}</div></div>${licItens(rows, $)}</li>`;
    // Argo
    const a = [], parc = P.lic.forma === 'boleto' && P.lic.parcelas > 1, xa = PG.parcelas(D.argo, P.lic.parcelas);
    if (D.argo > 0 || !D.temRev) a.push(liLic(PG.curtoLic(P, D.argo) + (PG.tem(pg) ? '' : ' (proposta anterior à escolha da forma)'), $(D.argo), parc ? `${P.lic.parcelas}x de ${$(xa.valor)}` : 'à vista', licRows.filter(x => !x.cobRev)));
    a.push(li('Mensalidade', 'Boleto, vencimento todo dia 5', '', $(p.totMen) + '/mês', ''));
    if (!D.comDes) a.push(li('Implantação', 'Remota', '', 'Sem custo', ''));
    else if (!D.impRev) a.push(li('Deslocamento da implantação', PG.curtoImp(P) + ', depois que a implantação termina', '', desV, desSv));
    const unicoA = D.argo + (D.comDes && !D.impRev && !comb ? Number(t.totDes) || 0 : 0);
    const argo = `<div class="ptsec arg"><h5>Resumo financeiro Argo <span class="ptfq">entra no contrato</span></h5><ul>${a.join('')}</ul>
      <div class="tot"><span>Pagamento único <b>${$(unicoA)}</b>${comb && D.comDes && !D.impRev ? ' + combustível' : ''}</span><span>Mensal <b>${$(p.totMen)}/mês</b></span></div></div>`;
    const revRows = licRows.filter(x => x.cobRev); // 1.12.15.006: licença da revenda isenta (R$ 0) também aparece, como Isento
    if (!D.temRev && !D.impRev && !revRows.length) return `<div class="ptfin">${argo}</div>`;
    // Revenda
    const r = [], pr = P.rev.forma === 'boleto' && P.rev.parcelas > 1, xr = PG.parcelas(D.rev, P.rev.parcelas);
    if (D.temRev) r.push(liLic(PG.curtoRev(P, D.rev), $(D.rev), pr ? `${P.rev.parcelas}x de ${$(xr.valor)}` : P.rev.forma === 'combinar' ? 'total' : 'à vista', revRows));
    else if (revRows.length) r.push(liLic('Sem cobrança', $(0), 'isento', revRows));
    if (D.impRev) r.push(li('Deslocamento da implantação', P.imp.forma === 'combinar' ? 'A combinar com a revenda' : PG.curtoImp(P) + ', depois que a implantação termina', '', desV, desSv));
    const unicoR = D.rev + (D.impRev && !comb ? Number(t.totDes) || 0 : 0);
    const rev = `<div class="ptsec rev"><h5>Resumo financeiro Revenda <span class="ptfq">cobrado à parte</span></h5><ul>${D.nome ? `<li><div class="d">${esc(D.nome)}<small>Cobra direto do cliente, fora do contrato da Argo</small></div></li>` : ''}${r.join('')}</ul>
      <div class="tot"><span>Total da revenda <b>${$(unicoR)}</b>${comb && D.impRev ? ' + combustível' : ''}</span></div></div>`;
    return `<div class="ptfin">${rev}${argo}</div>`;
  }
  function painelProposta() {
    if (C.direto) {
      const ls = C.propostasLivres || [], at = C.propostaVinc || '';
      return painel('proposta', 'Proposta', 'não se aplica ao cadastro direto', `<div class="ptsec"><h5>Sem proposta</h5><div class="ptgrid">
        <p class="ptnote full">Este cadastro foi feito direto no TASK, então a proposta não é obrigatória. Se uma proposta aprovada surgir depois para este cliente, vincule aqui para ela aparecer no card.</p>
        <label class="ptf full"><span>Vincular a uma proposta aprovada</span><select id="ptVinc"><option value="">Nenhuma</option>${ls.map(x => `<option value="${esc(x.id)}"${x.id === at ? ' selected' : ''}>Nº ${esc(x.numero || '')} · ${esc(x.cliente || '')}</option>`).join('')}</select></label>
      </div></div>`);
    }
    const p = C.p, l = (t, v) => v ? `<div class="ptf"><span>${t}</span><div class="ptro">${v}</div></div>` : '';
    return painel('proposta', 'Proposta', 'valores da proposta só para leitura', `<div class="ptsec"><h5>Proposta nº ${esc(p.numero || '')}</h5><div class="ptgrid">
      ${l('Cliente', esc(p.cliente))}${l('Tipo de cliente', esc(p.tipoCli || (p.dados && p.dados.tipoCli) || ''))}${l('CNPJ', esc(fmtCnpj(p.cnpj)))}${l('Cidade', esc(p.cidade))}${l('Contato', esc(p.contato))}${l('WhatsApp do contato', esc(p.fone || foneFmt(dig(p.waCli).replace(/^55(?=\d{10,11}$)/, ''))))}${l('Vendedor', esc(p.vendedor))}
      ${p.envioDireto && !p.aprovadoNome ? l('Aprovação', 'Enviada com o contrato por ' + esc(p.envioDiretoPor || p.vendedor || 'vendedor') + `<small>${esc(fmtTs(p.aprovadoEm))}</small>`) : ''}${l('Aprovada por', p.aprovadoNome ? esc(p.aprovadoNome) + (p.aprovadoCargo ? ' (' + esc(p.aprovadoCargo) + ')' : '') + `<small>${esc(fmtTs(p.aprovadoEm))}</small>` : '')}
      <div class="ptbtns full"><button type="button" class="verprop" data-pta="ver" title="Abre o PDF da proposta aqui na tela"><svg class="icover" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Visualizar proposta</button><button type="button" data-pta="pdf">Ver proposta (PDF)</button></div></div></div>${resumoFinHtml(p)}${valoresCnpjHtml(p)}${impFilialHtml(p)}`);
  }
  function painelE2() {
    const e2 = C.e2;
    if (C.direto) return ''; // cadastro direto: sem a aba Pré-Contrato (nada dela é exigido no Salvar final)
    if (!e2) return painel('e2', 'Pré-Contrato', '', '<p class="ptnote">O cliente ainda não enviou o Pré-Contrato.</p>');
    const hist = (e2.alteracoes || []).slice(-5).reverse().map(a => `<div>${esc(a.por)} alterou ${esc((a.campos || []).join(', '))} em ${esc(new Date(a.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</div>`).join('');
    return painel('e2', 'Pré-Contrato', C.semPre ? 'opcional · o contrato foi assinado na Aprovei' : `preenchido pelo cliente${e2.em ? ' em ' + esc(fmtTs(e2.em)) : ''} · editável`, (C.semPre ? '<p class="ptnote">O cliente não preencheu o Pré-Contrato. Nada aqui é obrigatório: complete só o que precisar, como o endereço para o termo do PIX.</p>' : '') + secs2Cli().map(s => `<div class="ptsec"><h5>${esc(s.titulo)}</h5><div class="ptgrid" data-e2>${camposHtml(s.campos, 'e2:', prefixar(C.v2, 'e2:'), C.anx)}</div></div>`).join('') + (hist ? `<div class="pthist">${hist}</div>` : '<p class="ptnote">Alterar um dado aqui corrige o dado original e registra quem alterou.</p>'));
  }
  // Dados complementares: o que saiu do formulário do cliente (não entra no contrato) e o vendedor completa aqui
  // Cada seção do Pré-Contrato com campos marcados "Pré TASK" vira um item próprio do menu, com o título da seção
  const tituloComp = t => String(t || 'Dados complementares').replace(/:\s*$/, '').trim();
  // Seção do Pré-Contrato que entra dentro de uma seção do Pré TASK em vez de ter item próprio:
  // a escolhida no campo pretaskEm (título da seção do Pré TASK) ou, por padrão, Dados bancários / boleto dentro de TEF / PIX
  function destinoComp(sc) {
    const ps = secoesParam(C.cfg4);
    let v = sc.setor;
    if (!v && /boleto|banc[aá]ri/i.test(sc.titulo || '')) { const t = ps.find(x => /tef|pix/i.test(x.titulo || '')); v = t ? (t.id || t.titulo) : ''; } // padrão até o ADM escolher
    return alvoSetor(v || 'proprio', ps, -1);
  }
  function blocoComp(sc, semAbas) {
    const tit = tituloComp(sc.titulo);
    if (!C.e2) return `<div class="ptsec"><h5>${esc(tit)}</h5><div class="ptgrid"><p class="ptnote full">Libera quando o cliente enviar o Pré-Contrato.</p></div></div>`;
    if (contabPorFil(sc)) return contabFiliais(sc, tit, null, !semAbas);
    return `<div class="ptsec"><h5>${esc(tit)}<small>do Pré-Contrato · não entra no contrato</small></h5><div class="ptgrid" data-e2>${notaContabCentral(sc)}${camposHtml(sc.campos, 'e2:', prefixar(C.v2, 'e2:'), C.anx)}</div></div>`;
  }
  // 1.12.10.044: Central com 2 ou mais filiais: os dados da empresa contábil e do contador, o Financeiro e (1.12.10.047) a Homologação de Boleto são filial por filial.
  // A F1 continua no Pré-Contrato (chaves e2:); as outras ficam nos valores do Pré TASK (f{j}__ct_...), com "Copiar dados da F1"
  function contabFiliais(sc, tit, tk, abas, kf) {
    const fils = C.pre.filiais, at = Math.min(C.filAtiva, fils.length - 1), si = secs2Comp().findIndex(x => x.titulo === sc.titulo);
    return (abas ? barraFil(fils, at, kf) : '') +
      fils.map((f, j) => `<div class="ptsec" data-ptfp="${j}"${j === at ? '' : ' hidden'}><h5>${esc(tit)}<small>${esc([f.cod, f.razao].filter(Boolean).join(' · '))}</small></h5><div class="ptgrid" data-e2>${j ? `<div class="ptbtns full"><button type="button" data-ptcopiact="${j}" data-ctsec="${si}">Copiar dados da ${esc(fils[0].cod)}</button></div>` : ''}${notaContabCentral(sc)}${j ? camposHtml(sc.campos, prefCt(j), C.v, C.anx, tk) : camposHtml(sc.campos, 'e2:', prefixar(C.v2, 'e2:'), C.anx, tk)}</div></div>`).join('');
  }
  const compDentro = i => secs2Comp().filter(sc => destinoComp(sc) === i);
  // Blocos que entram dentro de Status e datas ou Implantação: seções do Pré TASK e do Pré-Contrato com esse setor
  const dentroDe = (alvo, ps) => ps.map((s, i) => setorSec(ps, i) === alvo ? painelParam(s, i, true) : '').join('') + compDentro(alvo).map(sc => blocoComp(sc)).join('');
  function painelE2c() {
    return secs2Comp().map((sc, i) => {
      if (destinoComp(sc) !== 'proprio') return '';
      const id = 'e2c' + i, tit = tituloComp(sc.titulo);
      if (!C.e2) return painel(id, tit, 'dados complementares', '<p class="ptnote">Libera quando o cliente enviar o Pré-Contrato.</p>');
      // 1.12.10.007: a pergunta do setor (ex.: "Vai gerar boletos diretamente pelo sistema Argo?") vai para o quadro do topo, como no TEF / PIX
      const gc = (sc.campos || []).find(ehPergSetor), g = gc ? { sec: sc, c: gc, e2: true } : null, tk = g ? new Set([gc.k]) : null;
      return painel(id, tit, 'completados pelo vendedor · não entram no contrato' + (contabPorFil(sc) ? ' · filial por filial' : ''), (g ? caixaSetor(g, { titulo: tit }) : '') + '<p class="ptnote">' + (C.v2 && C.v2.compEm ? 'Já vem com o que o cliente respondeu no formulário de informações complementares. Confira e complete o que faltar.' : 'Estes dados não estão no Pré-Contrato. Envie ao cliente o formulário de informações complementares, ou confirme com ele e preencha aqui.') + '</p>' + (contabPorFil(sc) ? contabFiliais(sc, tit, tk, true, g ? (j => (j ? prefCt(j) : 'e2:') + gc.k) : null) : `<div class="ptsec"><h5>${esc(tit)}</h5><div class="ptgrid" data-e2>${notaContabCentral(sc)}${camposHtml(sc.campos, 'e2:', prefixar(C.v2, 'e2:'), C.anx, tk)}</div></div>`));
    }).join('');
  }
  const prefixar = (o, pre) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [pre + k, v]));
  function painelContrato() {
    if (C.direto) return painel('contrato', 'Contratos e Termos', 'não se aplica ao cadastro direto', '<p class="ptnote">Cadastro direto no TASK: o contrato não é obrigatório para seguir com a implantação.</p>');
    const p = C.p, l = (t, v) => `<div class="ptf"><span>${t}</span><div class="ptro">${v || '<small>—</small>'}</div></div>`;
    return painel('contrato', 'Contratos e Termos', 'contrato e termos aceitos ficam só para leitura', `<div class="ptsec"><h5>Aceite do contrato</h5><div class="ptgrid">
      ${p.ctAceitoEm ? '' : `<p class="ptnote full">${p.ctEm ? 'Contrato enviado, aguardando o aceite do cliente.' : 'Contrato ainda não gerado.'} Os dados do Pré TASK podem ser adiantados agora com o salvar parcial; o salvar final libera quando o contrato for aceito.</p>`}
      ${l('Aceito por', esc(p.ctAceitoNome))}${l('CPF', esc(p.ctAceitoCpf))}${l('Cargo', esc(p.ctAceitoCargo))}${window.sgAprovei && window.sgAprovei.de(p) ? l('Assinado na Aprovei em', esc(window.sgAprovei.dataBr(p.ctAceite.assinadoEm))) : l('Data do aceite', esc(fmtTs(p.ctAceitoEm)))}
      ${C.verContrato && (window.sgAprovei ? window.sgAprovei.temContrato(p) : p.ctEm) ? '<div class="ptbtns full">' + (window.sgVerContratoTela ? '<button type="button" class="verprop" data-pta="ctver" title="Abre o contrato aqui na tela"><svg class="icover" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Visualizar contrato</button>' : '') + '<button type="button" data-pta="contrato">Ver contrato (PDF)</button></div>' : ''}</div></div>${C.pid && window.TermoPix ? '<div data-pttc><div class="ptsec"><h5>Termos do TEF / PIX</h5><div class="ptgrid"><p class="ptnote full">Carregando os termos…</p></div></div></div>' : ''}`);
  }
  /* 1.12.10.061: Contrato também lista os termos do TEF / PIX (termosPix da proposta), um bloco por termo (por filial na Central),
     com a situação da assinatura e os botões Visualizar termo (mesmo visualizador do contrato) e Ver termo (PDF) */
  const termoInfo = t => { const m = String(t.origem || '').split('|'), pref = m[1] && m[1] !== 'base' ? m[1] : '', j = +((pref.match(/^f(\d+)__/) || [])[1] || 0); return { pref, j, tipo: t.tipo || (m[2] === 'gpos' ? 'gpos' : 'tef') }; };
  const termoArq = t => (termoInfo(t).tipo === 'gpos' ? 'Termo de adesao PIX PDV movel - ' : 'Termo de adesao PIX TEF - ') + String((t.cliente && t.cliente.razao) || 'cliente').replace(/[\\/:*?"<>|]/g, '') + '.pdf';
  async function ligarTermosCt(root) {
    const box = root.querySelector('[data-pttc]'); if (!box) return;
    const l = (t, v) => `<div class="ptf"><span>${t}</span><div class="ptro">${v || '<small>—</small>'}</div></div>`;
    try {
      const { F, db } = C, q = await F.getDocs(F.query(F.collection(db, 'termosPix'), F.where('pid', '==', C.pid)));
      const fils = (C.pre && C.pre.filiais) || [], varias = fils.length > 1;
      const ts = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => { const x = termoInfo(a), y = termoInfo(b); return x.j - y.j || (x.tipo === 'gpos') - (y.tipo === 'gpos'); });
      C.termosCt = ts;
      if (!ts.length) { box.innerHTML = '<div class="ptsec"><h5>Termos do TEF / PIX</h5><div class="ptgrid"><p class="ptnote full">Nenhum termo gerado para este cliente. O termo é enviado no item TEF / PIX, quando o PIX TEF Fixo ou o PIX Integrado GPOS está como Sim.</p></div></div>'; return; }
      box.innerHTML = ts.map((t, i) => {
        const inf = termoInfo(t), f = fils[inf.j] || {}, a = t.aceitoEm && t.aceite;
        const sub = varias ? [f.cod, f.razao || (t.cliente && t.cliente.razao)].filter(Boolean).join(' · ') : '';
        const env = t.enviadoEm || t.criadoEm, envTxt = env ? 'enviado em ' + fmtTs(env) : 'gerado, ainda não enviado';
        return `<div class="ptsec"><h5>${esc(termoNome(inf.tipo))}${sub ? `<small>${esc(sub)}</small>` : ''}</h5><div class="ptgrid">
          ${a ? '' : `<p class="ptnote full">Aguardando a assinatura do cliente (${esc(envTxt)}). O envio fica no item TEF / PIX.</p>`}
          ${l('Assinado por', a ? esc(t.aceite.nome) : '')}${l('CPF', a ? esc(t.aceite.cpf) : '')}${l('Situação', a ? '<span class="pttcok">Assinado</span>' : '<span class="pttcag">Aguardando assinatura</span>')}${l('Data da assinatura', a ? esc(fmtTs(t.aceitoEm) || window.TermoPix.dataHora(t.aceite)) : '')}
          <div class="ptbtns full">${window.sgVerArquivo ? `<button type="button" class="verprop" data-pttc-ver="${i}" title="Abre o termo aqui na tela"><svg class="icover" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Visualizar termo</button>` : ''}<button type="button" data-pttc-pdf="${i}">Ver termo (PDF)</button></div></div></div>`;
      }).join('');
    } catch (e) { console.error('Termos no Contrato:', e); box.innerHTML = '<div class="ptsec"><h5>Termos do TEF / PIX</h5><div class="ptgrid"><p class="ptnote full">Não foi possível carregar os termos agora.</p></div></div>'; }
  }
  function abrirTermoCt(bt) {
    const ver = bt.dataset.pttcVer != null, t = (C.termosCt || [])[+(ver ? bt.dataset.pttcVer : bt.dataset.pttcPdf)]; if (!t) return;
    const blob = () => window.TermoPix.pdf(t).output('blob'), nome = termoArq(t);
    if (ver) return window.sgVerArquivo(termoNome(termoInfo(t).tipo), [(t.cliente && t.cliente.razao), t.cliente && t.cliente.cnpj].filter(Boolean).join(' · ') || 'Termo do cliente', async () => ({ blob: blob(), nome }), { direto: true });
    try { const url = URL.createObjectURL(blob()); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000); } catch (e) { msg('Não foi possível gerar o PDF do termo agora.'); }
  }
  /* 1.12.91: Termo de adesão PIX TEF (SiTef – Software Express). Com Sim no Pix TEF Fixo, o bloco mostra o termo: botão de envio
     pelo WhatsApp (link termo-pix.html#<id>), Copiar link, o status (aguardando / assinado) e o PDF assinado.
     O termo fica em termosPix/{id aleatório} (leitura pública por id; origem = proposta ou card do TASK + filial). Os dados do
     cliente vêm do Pré-Contrato; no cadastro direto no TASK, sem eles, pede o contrato social. Não trava o salvar */
  // 1.12.93: também no PIX Integrado GPOS (termo do PDV móvel). tipo: 'tef' ou 'gpos'
  const termoSns = s => (s.campos || []).filter(c => c.tipo === 'simnao' && (/pix\s+tef\s+fixo/i.test(c.label || '') || /pix\s+integrado\s+gpos/i.test(c.label || ''))).map(c => ({ sn: c, tipo: /gpos/i.test(c.label || '') ? 'gpos' : 'tef' }));
  const termoNome = tipo => window.TermoPix.nomeTermo({ tipo });
  function termoPainel(sn, pref) {
    if (!C || (!C.pid && !C.tid) || !window.TermoPix || !sn) return '';
    const m = termoSns({ campos: [sn] })[0]; if (!m) return '';
    return `<div class="ptdw" data-dep="${esc(pref + sn.k)}"><div class="pttermo full" data-pttermo="${esc(pref)}" data-tipo="${m.tipo}"><b class="tt">${esc(termoNome(m.tipo))}</b><div class="stl"><span class="k">Status</span><span class="st">Carregando…</span></div><small class="ds">O cliente precisa assinar antes da ativação do PIX.</small></div></div>`;
  }
  const termoChave = (pref, tipo) => pref + '|' + tipo;
  const termoOrigem = (pref, tipo) => (C.pid ? 'p_' + C.pid : 't_' + C.tid) + '|' + (pref || 'base') + (tipo === 'gpos' ? '|gpos' : '');
  const termoLink = id => new URL('termo-pix.html', location.href).href.split('#')[0].split('?')[0] + '#' + id;
  const v2Lab = re => { for (const sc of (C.cfg2.secoes || [])) for (const c of (sc.campos || [])) if (re.test(String(c.label || '').trim()) && String(C.v2[c.k] || '').trim()) return String(C.v2[c.k]).trim(); return ''; };
  function termoCliente(pref) {
    const m = String(pref).match(/^f(\d+)__/), j = m ? +m[1] : 0, fil = C.pre.filiais[j] || {}, inf = fil.info || {}, p = C.p || {};
    const [cid0, uf0] = String(p.cidade || '').split(/\s+-\s+/);
    const v2cn = dig(C.v2.cnpj || v2Lab(/^cnpj$/i)), base = !j || !dig(fil.cnpj) || dig(fil.cnpj) === v2cn;
    if (base) return { razao: C.v2.razao || v2Lab(/raz[aã]o social/i) || fil.razao || p.cliente || '', cnpj: fmtCnpj(C.v2.cnpj || v2Lab(/^cnpj$/i) || fil.cnpj || p.cnpj || ''),
      endereco: v2Lab(/^(endere[cç]o|logradouro|rua)\b/i), numero: v2Lab(/^(n[uú]mero|n[º°o]\.?)$/i), bairro: v2Lab(/^bairro$/i),
      cidade: v2Lab(/^(cidade|munic[ií]pio)$/i) || fil.cidade || cid0 || '', uf: v2Lab(/^(estado|uf)$/i) || fil.uf || p.uf || uf0 || '' };
    return { razao: fil.razao || inf.razao || '', cnpj: fmtCnpj(fil.cnpj), endereco: inf.logradouro || inf.rua || inf.endereco || '', numero: inf.numero || '', bairro: inf.bairro || '', cidade: fil.cidade || inf.municipio || '', uf: fil.uf || inf.uf || '' };
  }
  function termoContato(root, pref) {
    const sc = (C.cfg4.secoes || []).find(x => x.id === 'contatoTefPix') || (C.cfg4.secoes || []).find(x => /contato.*tef/i.test(x.titulo || ''));
    const cs = (sc && sc.campos) || [], kN = (cs.find(c => /nome/i.test(c.label || '')) || {}).k, kF = (cs.find(c => c.tipo === 'telefone' || /telefone|whats/i.test(c.label || '')) || {}).k;
    const val = k => { if (!k) return ''; for (const kk of [pref + k, k, 'f0__' + k]) { const el = root.querySelector(`[data-pk="${CSS.escape(kk)}"]`); const v = el ? el.value : C.v[kk]; if (String(v || '').trim()) return String(v).trim(); } return ''; };
    // 1.12.98: vai para quem assinou o contrato (aceite); sem contrato aceito, o Contato Cliente: TEF / PIX ou o responsável do Pré-Contrato
    const rep = (C.p && C.p.ctAceite && C.p.ctAceite.representante) || {};
    // contrato da Aprovei: lá o signatário costuma ser o nome da empresa e vem sem telefone; vai para o contato do cliente
    if (window.sgAprovei && window.sgAprovei.de(C.p)) { const dT = !!val(kN), dR = !dT && !!C.v2.respNome; return { nome: val(kN) || C.v2.respNome || C.p.contato || '', fone: dig(val(kF) || (dT ? '' : C.v2.respFone) || (dT || dR ? '' : C.p.waCli || C.p.fone) || ''), cpf: dR ? C.v2.respCpf || '' : '', origem: dT ? 'Contato Cliente: TEF / PIX' : dR ? 'responsável do Pré-Contrato' : 'contato da proposta' }; }
    if (C.p && C.p.ctAceitoNome) return { nome: rep.nome || C.p.ctAceitoNome, fone: dig(rep.fone || ''), cpf: rep.cpf || C.p.ctAceitoCpf || '', origem: 'quem assinou o contrato' };
    return { nome: val(kN) || C.v2.respNome || C.v2.tecNome || '', fone: dig(val(kF) || C.v2.respFone || C.v2.tecFone || ''), cpf: C.v2.respCpf || '', origem: val(kN) ? 'Contato Cliente: TEF / PIX' : 'responsável do Pré-Contrato' };
  }
  async function termoBuscar(pref, tipo) {
    const ch = termoChave(pref, tipo); C.termos = C.termos || {}; if (C.termos[ch] !== undefined) return C.termos[ch];
    const { F, db } = C, qq = F.query(F.collection(db, 'termosPix'), F.where('origem', '==', termoOrigem(pref, tipo)));
    let q; try { q = F.getDocsFromServer ? await F.getDocsFromServer(qq) : await F.getDocs(qq); } catch (e) { q = await F.getDocs(qq); } // 1.12.92: status da assinatura sempre do servidor
    const d = q.docs[0]; C.termos[ch] = d ? { id: d.id, ...d.data() } : null; return C.termos[ch];
  }
  function termoPintar(box) {
    const pref = box.dataset.pttermo, tipo = box.dataset.tipo || 'tef', t = (C.termos || {})[termoChave(pref, tipo)], a = t && t.aceitoEm && t.aceite;
    box.classList.toggle('ok', !!a);
    // 1.12.10.017: linha própria de Status (selo + quando/por quem), para os botões não quebrarem de linha
    const env = t && t.enviadoEm ? (t.enviadoEm instanceof Date ? t.enviadoEm : t.enviadoEm.toDate ? t.enviadoEm.toDate() : null) : null;
    const envTxt = env ? 'enviado em ' + env.toLocaleDateString('pt-BR') + ' às ' + env.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    const st = a ? '✓ Assinado' : t ? 'Aguardando assinatura' : 'Ainda não enviado';
    const det = a ? `por ${esc(t.aceite.nome)}${t.aceite.cpf ? ' (CPF ' + esc(t.aceite.cpf) + ')' : ''} em ${esc(window.TermoPix.dataHora(t.aceite))}` : esc(envTxt);
    box.innerHTML = `<b class="tt">${esc(termoNome(tipo))}</b><div class="stl"><span class="k">Status</span><span class="st">${st}</span>${det ? `<small>${det}</small>` : ''}</div><small class="ds">O cliente precisa assinar antes da ativação do PIX.</small>` +
      '<span class="ac">' + (a ? `<button type="button" data-ptt="pdf">⬇ Baixar termo assinado</button>` : `<button type="button" class="zap" data-ptt="zap">Enviar termo pelo WhatsApp</button><button type="button" data-ptt="link">Copiar link</button>`) + '</span>' +
      (a ? '' : (() => { const ct = termoContato(box.closest('#ptDlg') || document, pref), ff = ct.fone ? foneFmt(ct.fone) : 'sem telefone';
        return `<div class="para"><small>Vai para <b>${esc(ct.nome || 'contato não informado')}</b> (${esc(ff)}) · ${esc(ct.origem)}</small>
          <label class="outra"><input type="checkbox" data-ptoutra> Enviar para outra pessoa</label>
          <span class="outraf" hidden><input type="text" data-ptonome placeholder="Nome de quem vai assinar" autocomplete="off"><input type="tel" data-ptofone placeholder="WhatsApp com DDD" inputmode="tel" autocomplete="off"></span></div>`; })()) +
      '<span class="falta" hidden></span>';
  }
  async function termoGarantir(root, pref, tipo, outro) {
    const cli = termoCliente(pref), falta = window.TermoPix.faltas(cli);
    if (falta.length) { const e = new Error((C.direto ? 'Para gerar o termo, peça o contrato social do cliente e preencha os dados da empresa no Pré-Contrato' : 'Para gerar o termo, complete os dados da empresa no Pré-Contrato') + ' (falta: ' + falta.join(', ') + ').'); e.falta = true; throw e; }
    const { F, db } = C, t = await termoBuscar(pref, tipo), ct0 = termoContato(root, pref), ct = outro || ct0;
    const sug = outro ? { nome: outro.nome, cpf: '' } : { nome: ct0.nome || C.v2.respNome || '', cpf: ct0.cpf || C.v2.respCpf || '' };
    const dados = { cliente: cli, sugestao: sug, contato: ct, enviadoEm: F.serverTimestamp(), por: (C.perfil && (C.perfil.nome || C.perfil.email)) || '' };
    if (t && t.aceitoEm) return t;
    if (t) { await F.updateDoc(F.doc(db, 'termosPix', t.id), dados); Object.assign(t, dados, { enviadoEm: new Date() }); return t; }
    const ref = F.doc(F.collection(db, 'termosPix'));
    const novo = { origem: termoOrigem(pref, tipo), tipo, pid: C.pid || '', tid: C.tid || '', ...dados, criadoEm: F.serverTimestamp(), porUid: (C.perfil && C.perfil.uid) || '', aceite: null, aceitoEm: null };
    await F.setDoc(ref, novo); return (C.termos[termoChave(pref, tipo)] = { id: ref.id, ...novo, enviadoEm: new Date() });
  }
  function ligarTermos(root) {
    const boxes = [...root.querySelectorAll('[data-pttermo]')]; if (!boxes.length) return;
    boxes.forEach(b => termoBuscar(b.dataset.pttermo, b.dataset.tipo || 'tef').then(() => termoPintar(b)).catch(e => { console.error('Termo PIX:', e); b.querySelector('.st').textContent = 'Não foi possível ver o status do termo agora.'; }));
    if (root._termoLigado) return; root._termoLigado = true;
    root.addEventListener('change', ev => { const c = ev.target.closest && ev.target.closest('[data-ptoutra]'); if (!c) return; const f = c.closest('.para').querySelector('.outraf'); f.hidden = !c.checked; if (c.checked) f.querySelector('input').focus(); });
    root.addEventListener('click', async ev => {
      const bt = ev.target.closest('[data-ptt]'); if (!bt) return; const box = bt.closest('[data-pttermo]'), pref = box.dataset.pttermo, tipo = box.dataset.tipo || 'tef', aviso = box.querySelector('.falta');
      const avisar = t => { aviso.textContent = t; aviso.hidden = !t; };
      avisar(''); const acao = bt.dataset.ptt;
      if (acao === 'pdf') { const t = C.termos[termoChave(pref, tipo)]; try { window.TermoPix.pdf(t).save((tipo === 'gpos' ? 'Termo de adesao PIX PDV movel - ' : 'Termo de adesao PIX TEF - ') + String(t.cliente.razao || 'cliente').replace(/[\\/:*?"<>|]/g, '') + '.pdf'); } catch (e) { avisar('Não foi possível gerar o PDF agora.'); } return; }
      let outro = null;
      if (box.querySelector('[data-ptoutra]')?.checked) {
        const nome = String(box.querySelector('[data-ptonome]').value || '').trim(), fone = dig(box.querySelector('[data-ptofone]').value);
        if (!nome) { avisar('Informe o nome de quem vai assinar.'); box.querySelector('[data-ptonome]').focus(); return; }
        if (fone.length < 10) { avisar('Informe o WhatsApp com DDD.'); box.querySelector('[data-ptofone]').focus(); return; }
        outro = { nome, fone, origem: 'outra pessoa' };
      }
      const w = acao === 'zap' ? window.sgWa.preabrir() : null; bt.disabled = true;
      try {
        const t = await termoGarantir(root, pref, tipo, outro), link = termoLink(t.id);
        if (acao === 'link') { try { await navigator.clipboard.writeText(link); avisar(''); bt.textContent = 'Link copiado ✓'; setTimeout(() => { bt.textContent = 'Copiar link'; }, 2500); } catch (e) { prompt('Copie o link do termo:', link); } }
        else {
          const ct = t.contato || {}, num = ct.fone ? (ct.fone.length <= 11 ? '55' + ct.fone : ct.fone) : '';
          const txt = `Olá${ct.nome ? ' ' + ct.nome.split(' ')[0] : ''}! Para ativarmos o recebimento via PIX ${tipo === 'gpos' ? 'no PDV móvel (GPOS)' : 'no TEF (SiTef – Software Express)'} da ${t.cliente.razao}, precisamos que o responsável assine o Termo de Responsabilidade e Adesão.\n\nPara ler e assinar, acesse:\n${link}\n\n${(C.perfil && C.perfil.nome) || ''} - Argo Sistemas`.replace(/\n\n - Argo Sistemas$/, '\n\nArgo Sistemas');
          window.sgWa.abrir(num, txt, w);
          if (!num) avisar('Sem o telefone de quem assinou o contrato: escolha o contato no WhatsApp, ou marque "Enviar para outra pessoa" e informe o número.');
        }
        termoPintar(box); if (acao === 'link') { const b2 = box.querySelector('[data-ptt="link"]'); if (b2) { b2.textContent = 'Link copiado ✓'; setTimeout(() => { b2.textContent = 'Copiar link'; }, 2500); } }
      } catch (e) { window.sgWa.fechar(w); console.error('Termo PIX:', e); avisar(e.falta ? e.message : 'Não foi possível preparar o termo (' + (e.code || e.message) + ').'); bt.disabled = false; }
    });
  }
  // 1.12.10.006: pergunta do setor (Sim / Não): "Vai ter TEF / PIX?", "Vai gerar boletos…", "Vai ter integração de terceiros?",
  // "Vai ter Conciliação de Cartões?". A primeira que aparece no item (nele ou num bloco que entra nele) vai para o topo
  const PERG_SETOR = [/^\s*vai\s+ter\s+tef/i, /boleto/i, /^\s*vai\s+ter\s+integra/i, /^\s*vai\s+ter\s+concilia/i];
  const ehPergSetor = x => x.tipo === 'simnao' && x.show !== false && /\?\s*$/.test(x.label || '') && PERG_SETOR.some(re => re.test(x.label || ''));
  function perguntaSetor(psX, i) {
    const ks = [i].concat(psX.map((x, k) => k !== i && setorSec(psX, k) === i ? k : -1).filter(k => k >= 0));
    for (const k of ks) { const c = (psX[k].campos || []).find(ehPergSetor); if (c) return { sec: psX[k], c }; }
    return null;
  }
  // 1.12.10.051: pergunta do setor respondida filial por filial: com Não (ou sem resposta) o setor inteiro some para aquela filial.
  // Devolve a chave da pergunta que fecha a seção k (seção por filial do item, menos a que tem a própria pergunta, que já se fecha sozinha)
  function chaveSetorFil(psX, k) {
    const sk = psX[k], it = setorSec(psX, k) === 'proprio' ? k : setorSec(psX, k); if (typeof it !== 'number' || !porFilial(sk)) return null;
    const g = perguntaSetor(psX, it); return g && g.sec !== sk && porFilial(g.sec) ? g.c.k : null;
  }
  function caixaSetor(g, s) {
    // e2: campo do Pré-Contrato (um só, sem filial); 1.12.10.047: na Central com 2+ filiais, Homologação de Boleto é por filial (F1 no Pré-Contrato)
    const e2f = g.e2 && contabPorFil(g.sec), fils = (!g.e2 && porFilial(g.sec)) || e2f ? C.pre.filiais : null, nome = String(s.titulo || '').trim();
    const chave = j => e2f ? (j ? prefCt(j) : 'e2:') + g.c.k : 'f' + j + '__' + g.c.k, vals = j => e2f && !j ? prefixar(C.v2, 'e2:') : C.v;
    const campo = fils ? `<div class="ptf ptsetqt"><span>${esc(g.c.label)}</span></div><div class="ptsetqf">${fils.map((f, j) => campoHtml({ ...g.c, label: f.cod || 'F' + (j + 1) }, chave(j), vals(j), C.anx)).join('')}</div>` : g.e2 ? campoHtml(g.c, 'e2:' + g.c.k, prefixar(C.v2, 'e2:'), C.anx) : campoHtml(g.c, g.c.k, C.v, C.anx);
    return `<div class="ptsetq">${campo}<p>Define se o setor <b>${esc(nome)}</b> tem trabalho neste cliente.${fils ? ' Responda por filial.' : ''} Com Não, as perguntas do setor somem${fils ? ' para aquela filial' : ''}.</p></div>`;
  }
  // 1.12.10.051: barra de filiais única no item. Os blocos por filial que entram num item por filial (Contato Cliente: TEF / PIX,
  // PIX, Dados bancários…) não têm barra própria: trocam de filial junto com a barra do item, que fica logo abaixo da pergunta do setor
  const barraFil = (fils, at, k) => `<div class="pttabs ptfilbar" role="tablist" aria-label="Filial">${fils.map((f, j) => `<button type="button" role="tab" data-ptfi="${j}" aria-selected="${j === at}">${esc([f.cod, f.tipo].filter(Boolean).join(' - '))}</button>`).join('')}</div>` +
    (k ? fils.map((f, j) => `<p class="ptnote ptfnada" data-ptfp="${j}" data-ptfk="${esc(k(j))}" data-ptfcod="${esc(f.cod || 'F' + (j + 1))}"${j === at ? '' : ' hidden'}></p>`).join('') : '');
  function painelParam(s, i, emb, topoK, abasFora) {
    const fils = C.pre.filiais, tit = String(s.bloco || s.titulo || '').replace(/:\s*$/, ''); // bloco: título do bloco quando difere do item do menu (TEF dentro de TEF / PIX)
    // dentro da aba Base e posto: sem painel próprio, só o bloco
    // Blocos de outras seções que entram neste item: os marcados "topo" (ex.: Contato Cliente: TEF / PIX) vêm antes dos campos do item
    const psX = secoesParam(C.cfg4);
    // 1.12.10.006: a pergunta que define se o setor tem trabalho no cliente vai para um quadro logo abaixo do título do item
    const g = emb ? null : perguntaSetor(psX, i), tk = emb ? topoK : g ? new Set([g.c.k]) : null;
    const dentro = topo => emb ? '' : psX.map((x, k) => k !== i && !!x.topo === topo && setorSec(psX, k) === i ? painelParam(x, k, true, tk, porFilial(s)) : '').join('');
    const at = Math.min(C.filAtiva, fils.length - 1), abas = porFilial(s) && !abasFora; const gk = chaveSetorFil(psX, i);
    // aviso da filial sem nada à mostra (pergunta do setor sem resposta ou com Não): chave da pergunta daquela filial
    const kFil = g && !g.e2 && porFilial(g.sec) ? (j => 'f' + j + '__' + g.c.k) : null;
    const antes = (g ? caixaSetor(g, s) : '') + (abas && !emb ? barraFil(fils, at, kFil) : '') + dentro(true), extra = dentro(false) + compDentro(i).map(sc => blocoComp(sc, porFilial(s) || !!abasFora)).join('');
    const pn = emb ? (id, t, sub, html) => `<div class="ptemb" data-ptp="${id}">${html}${extra}</div>` : (id, t, sub, html) => painel(id, t, sub, antes + html + extra);
    const cols = s.colunas ? ` data-cols="${esc(s.colunas)}"` : '';
    if (!porFilial(s)) return pn('p' + i, s.titulo, 'Parâmetros Pré TASK', `<div class="ptsec"><h5>${esc(tit)}</h5><div class="ptgrid"${cols}>${camposHtml(s.campos, '', C.v, C.anx, tk)}</div></div>`);
    return pn('p' + i, s.titulo, 'preenchido filial por filial', (abas && emb ? barraFil(fils, at) : '') +
      fils.map((f, j) => `<div class="ptsec" data-ptfp="${j}"${j === at ? '' : ' hidden'}><h5>${esc(tit)}<small>${esc([f.cod, f.razao].filter(Boolean).join(' · '))}</small></h5><div class="ptgrid"${cols}${gk ? ` data-dep="${esc('f' + j + '__' + gk)}"` : ''}>${j ? `<div class="ptbtns full"><button type="button" data-ptcopia="${j}" data-sec="${i}">Copiar dados da ${esc(fils[0].cod)}</button></div>` : ''}${camposHtml(s.campos, 'f' + j + '__', C.v, C.anx, tk)}</div></div>`).join(''));
  }
  // Troca a filial aberta em todas as barras e blocos por filial da tela (a filial escolhida vale para todos os itens)
  function filial(j) {
    const corpo = document.getElementById('ptCorpo'); if (!corpo) return; C.filAtiva = j;
    corpo.querySelectorAll('[data-ptfi]').forEach(b => b.setAttribute('aria-selected', String(+b.dataset.ptfi === j)));
    corpo.querySelectorAll('[data-ptfp]').forEach(x => { x.hidden = +x.dataset.ptfp !== j; });
  }
  // 1.12.10.061 (pedido do Diego): Anexos, em Dos passos anteriores. Todos os arquivos do cliente num lugar só (Pré-Contrato,
  // aceite do contrato, Pré TASK e fotos dos processos do TASK), por grupo e, na Central, por filial. Só leitura: nada do que é
  // gravado muda; enviar ou trocar arquivo continua nos campos de cada seção. Montagem em anexos-cliente.js (window.SgAnexos)
  function anexosCli() {
    if (!window.SgAnexos || !C) return [];
    const R = raizC(), an = (C.an || []).map(a => ({ ...a, R })).concat(C.anTask || []);
    return window.SgAnexos.montar({ an, valores: C.v, filiais: C.pre.filiais, setores: Object.fromEntries(((window.TK_MODS && window.TK_MODS.secoes) || []).map(x => [x.id, x.titulo || ''])) });
  }
  function painelAnexos() {
    if (!window.SgAnexos) return painel('anexos', 'Anexos', '', '<p class="ptnote">Não foi possível carregar os anexos. Atualize o app.</p>');
    window.SgAnexos.estilos();
    const pend = (C.p && C.p.e2Pendentes) || (C.e2 && C.e2.pendentes) || [];
    return painel('anexos', 'Anexos', 'todos os arquivos do cliente, em um só lugar · só leitura', `<div id="ptAnxCli">${window.SgAnexos.html(anexosCli(), { filiais: C.pre.filiais, pend })}</div>`);
  }
  // Liga Visualizar / Baixar / filial e, uma vez por abertura, busca as fotos dos processos no card do TASK
  function ligarAnexosCli(corpo) {
    const box = corpo.querySelector('#ptAnxCli'); if (!box || !window.SgAnexos) return;
    window.SgAnexos.ligar(box, C.F, C.db, anexosCli(), msg);
    if (C.anTask || C.direto) return; C.anTask = [];
    const c0 = C;
    (async () => {
      let tid = (C.task && C.task.id) || '';
      if (!tid && C.pid) try { const q = await C.F.getDocs(C.F.query(C.F.collection(C.db, 'tasks'), C.F.where('propostaId', '==', C.pid))); tid = (q.docs[0] || {}).id || ''; } catch (e) {}
      if (!tid || C !== c0) return;
      let l = []; try { l = (await C.F.getDocs(C.F.collection(C.db, 'tasks', tid, 'anexos'))).docs.map(d => ({ id: d.id, R: ['tasks', tid], ...d.data() })); } catch (e) { return; }
      if (C !== c0 || !l.length) return;
      C.anTask = l;
      const b2 = document.getElementById('ptAnxCli'); if (!b2) return;
      const pend = (C.p && C.p.e2Pendentes) || (C.e2 && C.e2.pendentes) || [], it = anexosCli();
      b2.innerHTML = window.SgAnexos.html(it, { filiais: C.pre.filiais, pend }); window.SgAnexos.ligar(b2, C.F, C.db, it, msg);
      const n = document.querySelector('#ptWrap .dgnav[data-pt="anexos"] .mdn'); if (n) n.textContent = it.length;
    })();
  }
  // Campos que faltam ficam destacados em amarelo
  function destacarFaltas() {
    const corpo = document.getElementById('ptCorpo'); if (!corpo) return;
    corpo.querySelectorAll('[data-hk="dataBase"],[data-hk="start"]').forEach(i => i.classList.toggle('falta', !i.value));
  }

  /* ---------- Cabeçalho, base e filiais ---------- */
  function colherCabecalho() {
    const corpo = document.getElementById('ptCorpo'); if (!corpo) return;
    const P = C.pre;
    corpo.querySelectorAll('[data-hk]').forEach(el => { const k = el.dataset.hk; if (k === 'qtd') return; P[k] = el.dataset.seg ? (el.querySelector('[aria-pressed=true]')?.dataset.v || '') : el.value.trim(); });
    incluirPorTipo(P);
    corpo.querySelectorAll('.ptfil tbody tr').forEach(tr => { const f = P.filiais[+tr.dataset.fi]; if (!f) return; const g = k => tr.querySelector(`[data-ff="${k}"]`); f.cod = g('cod').value.trim() || ('F' + (+tr.dataset.fi + 1)); f.tipo = g('tipo').value; f.cnpj = g('cnpj').value.trim(); f.razao = g('razao').value.trim(); const cu = g('cidade').value.trim().match(/^(.*?)(?:\s*[-\/]\s*([A-Za-z]{2}))?$/); f.cidade = (cu && cu[1] || '').trim(); f.uf = (cu && cu[2] || '').toUpperCase(); if (g('compdv')) f.comPdv = g('compdv').value; if (g('regime')) f.regime = g('regime').value; if (g('f100') && g('f100').checked) P.f100 = f.cod; });
  }
  // Guarda o que já foi digitado nos campos dos parâmetros e do Pré-Contrato antes de redesenhar
  function colherCampos() {
    const corpo = document.getElementById('ptCorpo'); if (!corpo) return;
    colherPista();
    corpo.querySelectorAll('[data-pk]').forEach(el => { const k = el.dataset.pk; const alvo = k.startsWith('e2:') ? C.v2 : C.v, kk = k.startsWith('e2:') ? k.slice(3) : k; let v = el.dataset.seg ? (el.querySelector('[aria-pressed=true]')?.dataset.v || '') : el.value; const o = corpo.querySelector(`[data-outro="${CSS.escape(k)}"]`); if (o && !o.hidden && o.value.trim()) v += ': ' + o.value.trim(); alvo[kk] = v; });
  }
  // Simples: nome fantasia da unidade (consulta do CNPJ); sem nome fantasia, a razão social. Central: "Central " + nome fantasia
  // Nome fantasia da unidade: o da consulta do CNPJ; sem consulta, o do Pré-Contrato quando o CNPJ é o mesmo do cliente
  function fantasiaUnid(f) {
    f = f || {}; const i = f.info || {}; if (String(i.fantasia || '').trim()) return String(i.fantasia).trim();
    const cc = dig((C.v2 && C.v2.cnpj) || C.p.cnpj); return (!dig(f.cnpj) || dig(f.cnpj) === cc) ? String((C.v2 && C.v2.fantasia) || '').trim() : '';
  }
  const sugestaoPosto = f => fantasiaUnid(f) || String((f && f.razao) || '').trim();
  function nomeSugerido(tipo) { const f = ((C.v2 && C.v2.fantasia) || C.p.cliente || '').trim(); if (tipo === 'Simples') return sugestaoPosto(C.pre.filiais[0]) || f; return !f || !tipo ? '' : /^central\b/i.test(f) ? f : 'Central ' + f; }
  // O nome do posto ainda é sugestão (pode ser trocado sozinho)? Vazio, a última sugestão, o nome fantasia/razão/cliente
  // ou o formato antigo "Posto - <razão>" / "Loja - <razão>"
  function nomeEhSugestao(nome, razaoAntes, sugAntes) { const n = String(nome || '').trim(); return !n || n === String(sugAntes || '').trim() || n === String(razaoAntes || '').trim() || n === nomePosto(razaoAntes) || n === nomePosto(razaoAntes, 'Loja') || n === ((C.v2 && C.v2.fantasia) || '').trim() || n === (C.p.cliente || '').trim(); }
  // Posto simples: ao achar (ou corrigir) a razão social ou o nome fantasia da unidade, o Nome do Posto acompanha, se ainda for sugestão.
  // tr.dataset.raz guarda a razão social anterior e tr.dataset.sug a última sugestão, para reconhecê-las como sugestão.
  // soVazio (abrindo a tela): só preenche se estiver vazio, no formato antigo "Posto - <razão>" ou ainda na sugestão anterior
  function sugerirNomePosto(tr, soVazio) {
    if (!C || C.pre.tipoBase !== 'Simples' || +tr.dataset.fi !== 0) return;
    const ni = document.querySelector('#ptCorpo [data-hk="nome"]'), raz = tr.querySelector('[data-ff="razao"]').value.trim(), razaoAntes = tr.dataset.raz || '';
    const f = { ...(C.pre.filiais[0] || {}), razao: raz, cnpj: tr.querySelector('[data-ff="cnpj"]').value }, sug = sugestaoPosto(f);
    if (!ni || !sug) return; const sugAntes = tr.dataset.sug || ''; tr.dataset.raz = raz; tr.dataset.sug = sug;
    const atual = ni.value.trim(), antigo = atual === nomePosto(raz) || atual === nomePosto(raz, 'Loja') || atual === nomePosto(razaoAntes) || atual === nomePosto(razaoAntes, 'Loja');
    if (soVazio ? (atual && !antigo && atual !== sugAntes) : !nomeEhSugestao(atual, razaoAntes, sugAntes)) return;
    ni.value = sug; C.pre.nome = sug; ni.classList.remove('erro', 'falta');
  }
  // "Filial Nova em Central" só vale com Tipo de Base Central; com Simples a Inclusão fica em Base Nova
  function incluirPorTipo(P) {
    if (P.tipoBase === 'Simples') { P.inclusao = 'Base Nova'; P.centralExistente = ''; }
    else if (P.tipoBase !== 'Central' && P.inclusao === 'Filial Nova em Central') { P.inclusao = ''; P.centralExistente = ''; }
  }
  function redesenhar() { setTimeout(() => { if (!C) return; colherCabecalho(); colherCampos(); bandeiraDoE2(); desenhar(); }, 0); }
  function cabecalhoMudou(ev) {
    const g = ev.target.closest('[data-hk]'); if (!g) return;
    const k = g.dataset.hk, antes = C.pre[k]; colherCabecalho();
    if (k === 'tipoBase' && C.pre.tipoBase !== antes) {
      // Nome sugerido: Simples = nome fantasia; Central = "Central " + nome fantasia (troca só se ainda for a sugestão do outro tipo)
      const sugAntes = nomeSugerido(antes);
      if (C.pre.tipoBase === 'Simples') { C.pre.filiais = C.pre.filiais.slice(0, 1); C.pre.f100 = ''; if (!C.pre.filiais.length) C.pre.filiais.push({ cod: 'F1', tipo: 'Posto', cnpj: fmtCnpj(C.v2.cnpj || C.p.cnpj), razao: C.v2.razao || '', cidade: C.v2.cidade || '', uf: C.v2.uf || '' }); }
      if (C.pre.tipoBase === 'Central' && !C.pre.filiais.length) C.pre.filiais.push({ cod: 'F1', tipo: 'Posto', cnpj: '', razao: '', cidade: '', uf: '' });
      incluirPorTipo(C.pre);
      if (!C.pre.nome || C.pre.nome === sugAntes) C.pre.nome = nomeSugerido(C.pre.tipoBase);
      redesenhar(); return;
    }
    if (k === 'inclusao' && C.pre.inclusao !== antes) { redesenhar(); return; }
    if (k === 'modalidade') modalMudou();
  }
  function ligarBase() {
    const corpo = document.getElementById('ptCorpo');
    const q = corpo.querySelector('[data-hk="qtd"]');
    if (q) q.addEventListener('change', () => setTimeout(() => { if (!C) return; colherCabecalho(); const n = Math.min(60, Math.max(1, parseInt(q.value, 10) || 1)); const L = C.pre.filiais; while (L.length < n) L.push({ cod: 'F' + (L.length + 1), tipo: 'Posto', cnpj: '', razao: '', cidade: '', uf: '' }); L.length = n; if (!L.some(f => f.cod === C.pre.f100)) C.pre.f100 = ''; colherCampos(); desenhar(); mostrar('base'); }, 0));
    // 1.12.10.009: a regra dos 3/7 dias fica na Data da Base, contada a partir da Data do Start (antes era o contrário).
    // Data do Start: escolha livre, a partir de hoje + N (para sobrar espaço para a Base).
    // Data da Base: de hoje até Start - N dias corridos (N = 3 ou 7 pela Conversão de Dados, ver diasStart). Base vazia com
    // Start preenchido recebe a sugestão Start - N. Start trocado e a Base depois do novo limite: a Base vai para Start - N.
    // Uma data já salva antes fica como está até alguém trocar a outra.
    if (!datasLivres()) { const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      const br = d => d.split('-').reverse().join('/');
      const base = corpo.querySelector('[data-hk="dataBase"]'), st = corpo.querySelector('[data-hk="start"]');
      const avisa = (i, t) => { i.classList.add('erro'); setTimeout(() => i.classList.remove('erro'), 2500); msg(t); };
      const digitando = (e, i) => e && e.type !== 'blur' && i.value && +i.value.slice(0, 4) < 1000; // ainda digitando o ano: confere ao sair do campo
      const minStart = () => somaDias(hoje, diasStart());
      const maxBase = () => (st && st.value ? baseDoStart(st.value) : '');
      const poeBase = v => { if (base.value !== v) { base.value = v; base.dispatchEvent(new Event('change', { bubbles: true })); } };
      // Limite da Base pelo Start; se o Start for uma data antiga (salva antes) e o limite ficar antes de hoje, não mexe na Base
      const ajustaBase = (tinhaSug) => {
        if (!base) return; const mx = maxBase(); base.max = mx && mx >= hoje ? mx : '';
        if (!mx || mx < hoje) return;
        const tinha = base.value;
        if (!tinha || tinha > mx || (tinhaSug && tinha === tinhaSug)) {
          poeBase(mx);
          if (tinha && tinha > mx) avisa(base, 'A Data da Base passou para ' + br(mx) + ': precisa ser pelo menos ' + diasStart() + ' dias corridos antes da Data do Start.');
        }
      };
      if (st) {
        st.min = minStart();
        let ultimoSt = st.value;
        const confere = e => {
          if (digitando(e, st)) return;
          if (st.value === ultimoSt) return;
          if (st.value && st.value !== st.defaultValue && st.value < st.min) {
            const volta = ultimoSt && ultimoSt >= st.min ? ultimoSt : st.defaultValue;
            st.value = volta;
            avisa(st, 'A Data do Start precisa ser a partir de ' + br(st.min) + ' (' + diasStart() + ' dias corridos depois de hoje, para caber a Data da Base).');
            if (st.value === ultimoSt) return;
          }
          ultimoSt = st.value; ajustaBase();
        };
        st.addEventListener('input', confere); st.addEventListener('change', confere); st.addEventListener('blur', confere);
      }
      if (base) {
        base.min = hoje;
        let ultima = base.value;
        const confere = e => {
          if (digitando(e, base)) return;
          if (base.value === ultima) return;
          const mx = maxBase(), ok = v => !v || v === base.defaultValue || (v >= hoje && (!mx || mx < hoje || v <= mx));
          if (!ok(base.value)) {
            const errou = base.value;
            base.value = ok(ultima) ? ultima : base.defaultValue;
            avisa(base, errou < hoje ? 'A Data da Base não pode ser anterior a hoje (' + br(hoje) + ').' : 'A Data da Base precisa ser até ' + br(mx) + ' (' + diasStart() + ' dias corridos antes da Data do Start).');
          }
          ultima = base.value;
        };
        base.addEventListener('input', confere); base.addEventListener('change', confere); base.addEventListener('blur', confere);
        // Start preenchido e Base ainda vazia: já sugere. Com os dois preenchidos, só põe o limite no calendário
        if (!base.value) ajustaBase(); else { const mx = maxBase(); base.max = mx && mx >= hoje ? mx : ''; }
        ultima = base.value;
        // Conversão de Dados (Sim/Não) ou Sistema Legado mudou: o prazo passa a 3 ou 7 dias. Base vazia, depois do novo
        // limite ou ainda igual à sugestão do prazo anterior vai para Start - o prazo novo
        let diasAntes = diasStart();
        const prazo = () => setTimeout(() => {
          if (!C) return; const d = diasStart(), nota = notaBase(), sm = corpo.querySelector('[data-notabase]');
          if (sm) sm.textContent = nota; base.title = nota;
          if (d === diasAntes) return; const antes = diasAntes; diasAntes = d;
          if (st) st.min = minStart();
          if (!st || !st.value) return;
          ajustaBase(baseDoStart(st.value, antes)); ultima = base.value;
        }, 0);
        const ehConv = e => { const k = e.target.closest('[data-pk]')?.dataset.pk; return k && ((C.cfg4 && C.cfg4.secoes) || []).filter(ehSecBase).some(sc => (sc.campos || []).some(c => c.k === k)); };
        corpo.addEventListener('pt-mudou', e => { if (ehConv(e)) prazo(); });
        corpo.addEventListener('change', e => { if (e.target.matches('select[data-pk]') && ehConv(e)) prazo(); });
      } }
    corpo.querySelectorAll('[data-hk="dataBase"],[data-hk="start"]').forEach(i => i.addEventListener('change', destacarFaltas));
    corpo.querySelectorAll('.ptfil tbody tr').forEach(tr => {
      const c = tr.querySelector('[data-ff="cnpj"]');
      c.addEventListener('input', () => { const d = dig(c.value).slice(0, 14); c.value = d.length === 14 ? fmtCnpj(d) : d; c.classList.remove('erro'); if (d.length === 14) buscarFil(tr, d); });
      const rz = tr.querySelector('[data-ff="razao"]'); tr.dataset.raz = rz.value.trim(); sugerirNomePosto(tr, true); // guarda a sugestão atual e troca o formato antigo "Posto - <razão>"
      tr.querySelector('[data-ff="tipo"]').addEventListener('change', () => sugerirNomePosto(tr));
      rz.addEventListener('input', e => { delete e.target.dataset.auto; sugerirNomePosto(tr); });
      // Com ou Sem PDV trocado aqui: o campo de PDVs da filial que veio da proposta acompanha (o que a pessoa digitou fica)
      const pv = tr.querySelector('[data-ff="compdv"]'); if (pv) pv.addEventListener('change', () => setTimeout(() => { if (!C) return; colherCabecalho(); colherCampos(); const pf = 'f' + tr.dataset.fi + '__'; camposPdv().forEach(([, c]) => { const k = pf + c.k; if (String(C.auto[k] || '').startsWith('Proposta · PDVs TEF')) { delete C.v[k]; delete C.auto[k]; } }); pdvsDaProposta(); desenhar(); mostrar('base'); }, 0));
      const r = tr.querySelector('[data-ff="f100"]'); if (r) r.addEventListener('change', () => setTimeout(() => { if (!C) return; colherCabecalho(); colherCampos(); desenhar(); mostrar('base'); }, 0));
      const d = dig(c.value); const f = C.pre.filiais[+tr.dataset.fi]; if (d.length === 14 && f && !f.info) buscarFil(tr, d, true);
      // Regime da filial: escolher à mão já confirma; "Confirmar" confirma o que veio do Pré-Contrato ou da Receita
      const rs = tr.querySelector('[data-ff="regime"]'), rb = tr.querySelector('[data-fregconf]');
      const rPinta = () => { const g = C.pre.filiais[+tr.dataset.fi]; if (!g || !rb) return; const ok = !!g.regime && g.regimeConf === g.regime; rb.setAttribute('aria-pressed', String(ok)); rb.textContent = ok ? '✓ Confirmado' : 'Confirmar'; if (ok) rb.classList.remove('erro'); };
      if (rs) rs.addEventListener('change', () => { const g = C.pre.filiais[+tr.dataset.fi]; if (!g) return; g.regime = rs.value; g.regimeConf = rs.value; g.regimeDe = ''; rs.classList.remove('erro'); const n = tr.querySelector('td.rg .ptauto'); if (n) n.remove(); rPinta(); conferirFinal(); });
      if (rb) rb.addEventListener('click', () => { const g = C.pre.filiais[+tr.dataset.fi]; if (!g) return; if (!g.regime) { rs && rs.focus(); return; } g.regimeConf = g.regimeConf === g.regime ? '' : g.regime; rPinta(); conferirFinal(); });
    });
    corpo.addEventListener('click', ev => {
      const t = ev.target.closest('[data-ptfi]'); if (t) { filial(+t.dataset.ptfi); return; }
      const cp = ev.target.closest('[data-ptcopia]'); if (cp) { colherCampos(); const j = cp.dataset.ptcopia, s = secoesParam(C.cfg4)[+cp.dataset.sec]; const ks = []; s.campos.forEach(c => { ks.push(c.k, c.k + '__det'); Object.values(c.cond || {}).forEach(l => (l || []).forEach(x => ks.push(x.k))); });
        gruposLista(s.campos).gs.forEach(g => { g.deps.forEach(c => { for (let r = 1; r < 200; r++) delete C.v['f' + j + '__' + kLin(c.k, r)]; }); for (let r = 1, n = nLinhas(g, 'f0__', C.v); r < n; r++) g.deps.forEach(c => ks.push(kLin(c.k, r))); }); /* linhas das listas (PDV Móvel…) */ ks.forEach(k => { if (C.v['f0__' + k] !== undefined && !Array.isArray(C.v['f0__' + k])) C.v['f' + j + '__' + k] = C.v['f0__' + k]; }); colherCabecalho(); desenhar(); mostrar(C.aba); msg('Dados copiados. Confira e salve.'); return; }
      const cc = ev.target.closest('[data-ptcopiact]'); if (cc) { colherCampos(); const pf = prefCt(cc.dataset.ptcopiact), sc = secs2Comp()[+cc.dataset.ctsec]; if (!sc) return; // Contábil / Financeiro: F1 (Pré-Contrato) para a filial
        sc.campos.forEach(c => [c.k, c.k + '__det'].concat(Object.values(c.cond || {}).flatMap(l => (l || []).map(x => x.k))).forEach(k => { if (C.v2[k] !== undefined && !Array.isArray(C.v2[k])) C.v[pf + k] = C.v2[k]; }));
        colherCabecalho(); desenhar(); mostrar(C.aba); msg('Dados copiados. Confira e salve.'); return; }
      if (ev.target.closest('[data-ptanp]')) return pesquisarAnp();
      const a = ev.target.closest('[data-pta]'); if (a) { if (a.dataset.pta === 'pdf') return verPdf(a); if (a.dataset.pta === 'ver') return verTela(); if (a.dataset.pta === 'ctver' && window.sgVerContratoTela) return window.sgVerContratoTela(C.pid, C.p); if (a.dataset.pta === 'contrato' && C.verContrato) return C.verContrato(C.pid, a); }
      const tc = ev.target.closest('[data-pttc-ver],[data-pttc-pdf]'); if (tc) return abrirTermoCt(tc);
      const ax = ev.target.closest('[data-ptanexo]'); if (ax) return baixar(ax);
    });
  }
  // Cadastro direto: pesquisa na base de postos da ANP (sem o CNPJ). O posto escolhido preenche CNPJ, razão social
  // e cidade da unidade (Posto simples, com a sugestão do Nome do Posto) ou da primeira filial
  // sem CNPJ (Central; com todas preenchidas, acrescenta uma filial). A Receita completa depois.
  function pesquisarAnp() {
    const box = document.getElementById('ptAnpBusca'); if (!box) return;
    const uf = v => (String(v || '').match(/[-\/]\s*([A-Za-z]{2})\s*$/) || [])[1] || '';
    const cids = [...document.querySelectorAll('#ptCorpo .ptfil [data-ff="cidade"]')].map(x => uf(x.value)).filter(Boolean);
    window.anpPesquisa(box, cids[0] || uf(C.p.cidade), async cnpj => {
      if (!C) return;
      let p = null; try { p = await window.anpPosto(cnpj); } catch (e) {}
      if (!C) return;
      const razao = (p && p.razao) || '', cidade = (p && p.municipio) || '', ufp = (p && p.uf) || '';
      const trs = [...document.querySelectorAll('#ptCorpo .ptfil tbody tr')];
      const ja = C.pre.tipoBase === 'Central' && trs.find(t => dig(t.querySelector('[data-ff="cnpj"]').value) === dig(cnpj));
      if (ja) { msg('Este posto já está na filial ' + (ja.querySelector('[data-ff="cod"]').value || '') + '.'); return; }
      const tr = C.pre.tipoBase === 'Central' ? trs.find(t => !dig(t.querySelector('[data-ff="cnpj"]').value)) : trs[0];
      if (!tr) {
        // Central com todas as filiais preenchidas: acrescenta uma (até 60) já com os dados da ANP
        colherCabecalho(); const L = C.pre.filiais; if (L.length >= 60) { msg('A Central já tem 60 filiais.'); return; }
        L.push({ cod: 'F' + (L.length + 1), tipo: 'Posto', cnpj: fmtCnpj(cnpj), razao, cidade, uf: ufp });
        colherCampos(); desenhar(); mostrar('base'); msg('Filial ' + L[L.length - 1].cod + ' acrescentada com os dados da ANP. Confira.'); return;
      }
      const c = tr.querySelector('[data-ff="cnpj"]'), r = tr.querySelector('[data-ff="razao"]'), cid = tr.querySelector('[data-ff="cidade"]');
      c.value = fmtCnpj(cnpj); c.classList.remove('erro'); delete tr.dataset.busca;
      if (razao) { r.value = razao; r.dataset.auto = '1'; } else if (r.dataset.auto === '1') r.value = '';
      cid.value = cidade ? [cidade, ufp].filter(Boolean).join(' - ') : '';
      sugerirNomePosto(tr);
      msg(p ? (C.pre.tipoBase === 'Central' ? 'Filial ' + (tr.querySelector('[data-ff="cod"]').value || '') + ' preenchida' : 'Preenchido') + ' com os dados da ANP. Confira.' : '');
      buscarFil(tr, dig(cnpj));
      c.focus();
    });
  }
  // Razão social e cidade da filial pela consulta do CNPJ
  async function buscarFil(tr, d, silencioso) {
    const i = +tr.dataset.fi, r = tr.querySelector('[data-ff="razao"]'), cid = tr.querySelector('[data-ff="cidade"]');
    if (tr.dataset.busca === d) return; tr.dataset.busca = d; if (!silencioso) r.placeholder = 'Buscando…';
    const info = window.cnpjInfo ? await window.cnpjInfo(d) : null;
    if (!C || dig(tr.querySelector('[data-ff="cnpj"]').value) !== d) return;
    const f = C.pre.filiais[i]; if (f) f.info = info;
    r.placeholder = info ? 'Razão social' : 'Não encontrada, digite';
    if (info && info.razao && (!r.value.trim() || r.dataset.auto === '1')) { r.value = info.razao; r.dataset.auto = '1'; }
    sugerirNomePosto(tr, silencioso); // abrindo a tela, só preenche se o nome estiver vazio
    if (info && info.municipio && !cid.value.trim()) cid.value = [info.municipio, info.uf].filter(Boolean).join(' - ');
    const rs = tr.querySelector('[data-ff="regime"]');
    if (info && f && rs && !rs.value) { const v = regOpReceita([...rs.options].map(o => o.value).filter(Boolean), info); if (v) { f.regime = v; f.regimeDe = 'Receita Federal'; f.regimeConf = ''; rs.value = v; const td = rs.closest('td'); if (td && !td.querySelector('.ptauto')) rs.insertAdjacentHTML('afterend', '<small class="ptauto">✓ Receita Federal. Confira.</small>'); } }
  }
  // Visualizar proposta: o PDF salvo na própria tela (visualizador do TASK, task.js), com Baixar
  function verTela() {
    const p = C.p || {}, nome = p.arquivo || 'Proposta Argo.pdf';
    const carregar = async () => {
      const s = await C.F.getDoc(C.F.doc(C.db, 'propostas', C.pid, 'arquivo', 'pdf')); if (!s.exists()) throw new Error('PDF não encontrado');
      const bin = atob(s.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { blob: new Blob([u8], { type: 'application/pdf' }), nome };
    };
    if (window.sgVerArquivo) return window.sgVerArquivo('Proposta nº ' + (p.numero || ''), `Proposta nº ${p.numero || ''} · ${p.cliente || ''}`, carregar, { direto: true });
    const b = document.querySelector('[data-pta="pdf"]'); if (b) verPdf(b);
  }
  async function verPdf(bt) {
    const janela = window.open('', '_blank'); const txt = bt.textContent; bt.disabled = true; bt.textContent = 'Abrindo…';
    try {
      const s = await C.F.getDoc(C.F.doc(C.db, 'propostas', C.pid, 'arquivo', 'pdf')); if (!s.exists()) throw new Error('PDF não encontrado');
      const bin = atob(s.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); if (janela && !janela.closed) janela.location.href = url; else window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { if (janela) janela.close(); msg('Não foi possível abrir a proposta (' + (e.code || e.message) + ').'); }
    finally { bt.disabled = false; bt.textContent = txt; }
  }
  async function baixar(bt) {
    bt.disabled = true;
    try {
      const { F, db } = C, R = raizC(), aid = bt.dataset.ptanexo, meta = (await F.getDoc(F.doc(db, ...R, 'anexos', aid))).data();
      const ps = await F.getDocs(F.collection(db, ...R, 'anexos', aid, 'partes'));
      const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join(''), bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], { type: meta.tipo || 'application/octet-stream' })), l = document.createElement('a'); l.href = url; l.download = bt.dataset.nome || meta.nome || 'anexo'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { msg('Não foi possível baixar (' + (e.code || e.message) + ').'); }
    finally { bt.disabled = false; }
  }

  /* ---------- Salvar ---------- */
  // Confere tudo o que é obrigatório. marcar=false: só conta (para habilitar o botão do salvar final)
  function validar(marcar) {
    const corpo = document.getElementById('ptCorpo');
    colherCabecalho(); colherCampos();
    SILENCIO = !marcar;
    try {
    const P = C.pre, central = P.tipoBase === 'Central';
    // 1) Cabeçalho, base e filiais
    const faltas = [];
    const segErro = k => { const s = corpo.querySelector(`[data-hk="${k}"]`); if (s && marcar) s.classList.add('erro'); };
    if (!P.modalidade) { faltas.push(['status', 'Modalidade de Implantação']); segErro('modalidade'); }
    // Trocar para Remoto pede quem implanta (decide os pontos da meta). Proposta que já era Remota sem essa escolha não trava
    if (!C.direto && P.modalidade === 'Remoto' && !P.implQuem && SM && SM.daProposta(C.p).mod !== 'Remoto') { faltas.push(['status', 'Quem faz a implantação remota']); segErro('implQuem'); }
    ['tipoBase', 'inclusao', 'potencial'].forEach(k => { if (!P[k]) { faltas.push(['base', { tipoBase: 'Tipo de Base', inclusao: 'Inclusão', potencial: 'Cliente Potencial' }[k]]); segErro(k); } });
    if (P.inclusao === 'Filial Nova em Central' && !P.centralExistente) { faltas.push(['base', 'Central que recebe a filial']); segErro('centralExistente'); }
    // Com a lista de Centrais carregada, o nome tem que ser um da lista (busca ou Criar Central). Um nome salvo antes continua valendo
    else if (P.inclusao === 'Filial Nova em Central' && C.centrais.length && !centralNaLista(P.centralExistente) && P.centralExistente !== ((C.e4 && C.e4.pre && C.e4.pre.centralExistente) || '')) { faltas.push(['base', 'Central que recebe a filial (escolha uma da lista)']); segErro('centralExistente'); }
    if (regFilOn()) P.filiais.forEach((f, j) => { if (f.regime && f.regimeConf === f.regime) return; faltas.push(['base', (f.regime ? 'confirmar o Regime Tributário da ' : 'Regime Tributário da ') + f.cod]); if (marcar) { const tr = corpo.querySelector(`.ptfil tbody tr[data-fi="${j}"]`); const el = tr && tr.querySelector(f.regime ? '[data-fregconf]' : '[data-ff="regime"]'); if (el) el.classList.add('erro'); } });
    else if ((C.e2 || C.direto) && campoRegime() && regAtual() && !regConfOk()) { faltas.push(['base', 'confirmar o Regime Tributário']); if (marcar) { const b = corpo.querySelector('[data-regconf]'); if (b) b.classList.add('erro'); } }
    if (P.tipoBase) {
      if (!P.nome) { faltas.push(['base', central ? 'Nome da Central' : 'Nome do Posto']); segErro('nome'); }
      corpo.querySelectorAll('.ptfil tbody tr').forEach(tr => { const f = P.filiais[+tr.dataset.fi]; if (dig(f.cnpj).length !== 14) { if (marcar) tr.querySelector('[data-ff="cnpj"]').classList.add('erro'); faltas.push(['base', 'CNPJ da ' + f.cod]); } if (!f.tipo) { if (marcar) tr.querySelector('[data-ff="tipo"]').classList.add('erro'); faltas.push(['base', 'Tipo da ' + f.cod]); } const cp = tr.querySelector('[data-ff="compdv"]'); if (cp && !f.comPdv) { if (marcar) cp.classList.add('erro'); faltas.push(['base', 'Com ou Sem PDV da ' + f.cod]); } });
      if (central && pedeF100() && !P.f100) { faltas.push(['base', 'qual filial é a F100']); if (marcar) { const r = corpo.querySelector('.ptfil [data-ff="f100"]'); if (r) r.classList.add('erro'); } }
      const cods = P.filiais.map(f => f.cod); if (new Set(cods).size !== cods.length) faltas.push(['base', 'códigos de filial repetidos']);
    }
    // 2) Pré-Contrato (só o que mudou é gravado)
    const e2Lido = { valores: {}, legiveis: {} }; let faltaE2 = null, faltaE2c = null; const secFalta = []; // todas as seções com obrigatório vazio (para a ordem da Validação)
    if (C.e2) secs2().forEach(s => { const r = lerCampos(corpo, s.campos.filter(c => !ehComp(c)), 'e2:', C.anx), rc = lerCampos(corpo, s.campos.filter(ehComp), 'e2:', C.anx); [r, rc].forEach(x => { Object.assign(e2Lido.valores, x.valores); Object.assign(e2Lido.legiveis, x.legiveis); }); faltaE2 = faltaE2 || r.falta; faltaE2c = faltaE2c || rc.falta; const pr = rc.falta && rc.falta.closest('[data-ptp]'); if (pr) secFalta.push(pr.dataset.ptp); });
    const fE2 = faltaE2 ? [['e2', 'campos obrigatórios do Pré-Contrato']] : [], pnC = faltaE2c && faltaE2c.closest('[data-ptp]'), fE2c = faltaE2c ? [[pnC ? pnC.dataset.ptp : 'e2c0', 'campos obrigatórios de ' + (pnC ? (pnC.querySelector('h4') || {}).firstChild?.textContent || 'Dados complementares' : 'Dados complementares')]] : [];
    faltas.push(...(C.direto ? fE2.concat(fE2c) : fE2c.concat(fE2))); // na ordem do menu
    // 3) Parâmetros Pré TASK (por filial quando for Central)
    const valores = {}, campos = {}, fila = []; let faltaP = null, abaP = null;
    const ps = secoesParam(C.cfg4), dadosFil = P.filiais.map(() => ({}));
    const filCtx = j => j == null ? { cod: '', cnpj: P.filiais[0] ? P.filiais[0].cnpj : (C.p.cnpj || ''), razao: (P.filiais[0] && P.filiais[0].razao) || C.p.cliente || '' } : { cod: P.filiais[j].cod, cnpj: P.filiais[j].cnpj, razao: P.filiais[j].razao };
    ps.forEach((s, i) => {
      const prefs = porFilial(s) ? P.filiais.map((_, j) => j) : [null];
      prefs.forEach(j => {
        const pref = j == null ? '' : 'f' + j + '__', cod = j == null ? '' : P.filiais[j].cod;
        const r = lerCampos(corpo, s.campos, pref, C.anx, cod ? l => cod + ' - ' + l : null);
        if (r.falta && !faltaP) { faltaP = r.falta; abaP = { aba: 'p' + i, fi: j }; }
        if (r.falta) secFalta.push('p' + i);
        Object.assign(valores, r.valores); Object.assign(campos, r.legiveis);
        if (j != null) Object.entries(r.legiveis).forEach(([k, x]) => { dadosFil[j][k.replace(cod + ' - ', '')] = x; });
        // imagens das linhas 2, 3… de uma lista (anexo naLinha, ex.: Cartões Frota e PDV Móvel): mesmo tratamento, chave da linha
        const k0 = new Set(s.campos.map(c => pref + c.k));
        (r.anxLin || []).filter(x => !k0.has(x.key)).forEach(x => { const st = x.st; st.salvos = st.salvos.map(a => ({ ...a, orig: a.orig || a.nome, nome: nomePadrao(a.orig || a.nome, '', filCtx(j)) })); valores[x.key] = st.salvos; st.novos.forEach(f => fila.push({ f, lista: st.salvos, campo: (cod ? cod + ' - ' : '') + x.label, nome: nomePadrao(f.name, '', filCtx(j)) })); });
        // anexos novos com o nome padrão
        s.campos.forEach(c => { if (c.tipo !== 'anexo') return; const key = pref + c.k, st = C.anx[key]; if (!st) return; const senha = String(st.senha || '').trim(); st.salvos = st.salvos.map(a => ({ ...a, orig: a.orig || a.nome, nome: nomePadrao(a.orig || a.nome, senha, filCtx(j)) })); valores[key] = st.salvos; st.novos.forEach(f => fila.push({ f, lista: st.salvos, campo: (cod ? cod + ' - ' : '') + c.label, nome: nomePadrao(f.name, senha, filCtx(j)) })); const de = cod ? ' (' + cod + ')' : '';
          // Certificado (novo ou já salvo) inválido: bloqueia o salvar final e o parcial, e a seção não conta como salva
          if (pfxDoCampo(st)) { if (!String(st.senha || '').trim()) faltas.push(['p' + i, 'senha do certificado', 'Informe a senha do certificado digital' + de + '.', j]); else if (st.pfxOk === false) faltas.push(['p' + i, 'senha do certificado não confere', 'A senha não confere com o certificado digital' + de + '.', j]); else if (st.pfxVenc) faltas.push(['p' + i, 'certificado vencido', 'O certificado digital' + de + ' está vencido' + (st.pfxAte ? ' desde ' + st.pfxAte.toLocaleDateString('pt-BR') : '') + '. Envie um certificado válido.', j]); if (st.pfxOk && st.cnpjRes === 'dif') faltas.push(['p' + i, 'CNPJ do certificado diferente da ' + (cod || 'filial'), (st.cnpjTxt || 'O CNPJ do certificado não é o do cliente.') + ' Envie o certificado do cliente.', j]); } });
      });
    });
    if (faltaP) faltas.push([abaP.aba, 'campos obrigatórios em ' + ps[+abaP.aba.slice(1)].titulo]);
    // 1.12.10.044: Contábil e Financeiro das filiais F2 em diante (Central): gravados com o Pré TASK, rótulo "F2 - Financeiro · E-mail…"
    let ctFi = null;
    if (C.e2) secs2Comp().forEach((sc, si) => { if (!contabPorFil(sc)) return; P.filiais.forEach((f, j) => { if (!j) return;
      const r = lerCampos(corpo, sc.campos, prefCt(j), C.anx, l => f.cod + ' - ' + rotCt(sc, l));
      Object.assign(valores, r.valores); Object.assign(campos, r.legiveis);
      if (r.falta) { const pn = r.falta.closest('[data-ptp]'), id = pn ? pn.dataset.ptp : 'e2c' + si; if (!ctFi) ctFi = { aba: id, fi: j }; faltas.push([id, 'campos obrigatórios de ' + tituloComp(sc.titulo) + ' (' + f.cod + ')']); secFalta.push(id); }
    }); });
    blocosBase().forEach(b => { const rb = lerCampos(corpo, b.campos, '', C.anx); Object.assign(valores, rb.valores); Object.assign(campos, rb.legiveis); if (rb.falta) faltas.push(['base', 'campos de ' + b.titulo]);
      // anexos dos blocos da aba (ex.: arquivos da conversão quando o sistema legado é Outros), com o nome original
      b.campos.forEach(c => { if (c.tipo !== 'anexo' || rb.valores[c.k] === undefined) return; const st = C.anx[c.k]; if (!st) return; valores[c.k] = st.salvos; st.novos.forEach(f => fila.push({ f, lista: st.salvos, campo: c.label, nome: f.name })); }); });
    if (window.SgPista) { const corpo2 = document.getElementById('ptCorpo'), porF = pistaPorFil(); pistaChaves().forEach(x => {
      const o = window.SgPista.limpar((corpo2 && window.SgPista.ler(corpo2, x.key)) || C.v[x.key]); if (!o) return;
      valores[x.key] = o; Object.assign(campos, window.SgPista.legivel(o, porF ? x.cod + ' - ' : ''));
      if (porF && x.j != null) Object.entries(window.SgPista.legivel(o, '')).forEach(([k, t]) => { dadosFil[x.j][k] = t; }); }); }
    return { P, central, faltas, e2Lido, valores, campos, fila, ps, dadosFil, abaP, secFalta, ctFi };
    } finally { SILENCIO = false; }
  }
  // Leva o cursor ao primeiro campo obrigatório vazio da tela aberta, pisca o destaque e escreve embaixo dele o que falta
  function irParaFalta(nome) {
    setTimeout(() => {
      const corpo = document.getElementById('ptCorpo'); if (!corpo) return;
      corpo.querySelectorAll('.ptfaltamsg').forEach(x => x.remove());
      // Todos os obrigatórios vazios da tela ficam em destaque (painel vermelho + aviso embaixo, o mesmo das páginas do cliente)
      const els = [...corpo.querySelectorAll('.erro')].filter(x => x.offsetParent !== null && !x.classList.contains('ptauto')); if (!els.length) return;
      if (!window.sgFaltaMarcar) { els[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); if (els[0].focus) els[0].focus({ preventScroll: true }); return; }
      sgFaltaLimpar(corpo);
      const regs = els.map(el => { const cel = el.closest('.ptfil td'), lab = cel || el.closest('.ptf'); return sgFaltaMarcar(el, { caixa: lab || null, ...(el.matches('[data-ptemail]') ? { msg: 'Nome de pessoa não pode ter @ nem ponto. Digite só o nome.' } : el.matches('[data-fregconf],[data-regconf]') ? { msg: 'Confirme o regime.' } : el.matches('[data-ff="f100"]') ? { msg: 'Marque a F100.' } : {}) }); }).filter(Boolean); // filiais: o aviso fica na célula do campo
      if (regs[0]) sgFaltaIr(regs[0]);
    }, 80);
  }
  const faltaTxt = faltas => 'Falta: ' + [...new Set(faltas.map(x => x[1]))].slice(0, 4).join(', ') + (faltas.length > 4 ? '…' : '.');
  // Botão do salvar final: só fica liberado com todos os obrigatórios preenchidos
  let _conf = null;
  function conferirFinal(ja) {
    clearTimeout(_conf);
    _conf = setTimeout(() => {
      const bt = document.getElementById('ptSalvar'); if (!C || !C.p || !bt || !document.getElementById('ptCorpo')) return;
      let f = []; try { f = validar(false).faltas; } catch (e) { return; }
      bt.classList.toggle('incompleto', f.length > 0); bt.setAttribute('aria-disabled', String(f.length > 0));
      bt.title = f.length ? faltaTxt(f) + ' Use "Salvar parcial" para guardar o que já foi preenchido.' : '';
      if (aguardaAceite()) { bt.setAttribute('aria-disabled', 'true'); bt.title = ACEITE_TXT; }
      // marcas do menu acompanham o preenchimento, sem precisar salvar
      try { colherCampos(); if (window.SgPista) { const corpo = document.getElementById('ptCorpo'); pistaChaves().forEach(x => window.SgPista.bandeira(corpo, x.key, pistaBandeira(x.j == null ? '' : 'f' + x.j + '__'))); } const M = marcadores(); document.querySelectorAll('#ptWrap .dgnav[data-pt]').forEach(b => { const n = M[b.dataset.pt], old = b.querySelector('.dgm'); if (!n || !old) return; const t = document.createElement('span'); t.innerHTML = n; old.replaceWith(t.firstChild); }); } catch (e) {}
    }, ja ? 0 : 350);
  }
  async function salvar(parcial) {
    if (!C || !C.p) return;
    if (soLeitura()) { msg(leituraTxt()); return; }
    // Salvar final sem aceite do contrato: confere de novo (o cliente pode ter aceitado com a tela aberta); se ainda não, só parcial
    if (!parcial && aguardaAceite()) {
      try { const r = await C.F.getDoc(C.F.doc(C.db, 'propostas', C.pid)); const a = r.exists() && r.data().ctAceitoEm; if (a) { C.p.ctAceitoEm = a; botoesAceite(); document.querySelector('#ptCorpo > .ptaceite')?.remove(); } } catch (e) {}
      if (aguardaAceite()) { msg(ACEITE_TXT); return; }
    }
    const bt = document.getElementById(parcial ? 'ptParcial' : 'ptSalvar');
    // Confere de novo todos os certificados antes de validar (a conferência da tela pode ainda estar em andamento)
    const comCert = Object.entries(C.anx || {}).filter(([, st]) => pfxDoCampo(st));
    if (comCert.length) { msg('Conferindo o certificado digital…'); await Promise.all(comCert.map(async ([k, st]) => aplicarCert(k, st, await checarCert(st), null))); msg(''); }
    const vres = validar(!parcial), { P, central, faltas, e2Lido, valores, campos, fila, ps, dadosFil, abaP, ctFi } = vres;
    // Certificado inválido (senha errada, vencido ou de outro CNPJ) não salva, nem parcial
    const certErr = faltas.filter(x => x[2]);
    if (certErr.length) {
      const [aba] = certErr[0]; mostrar(aba);
      if (certErr[0][3] != null) document.querySelector(`#ptCorpo [data-ptp="${aba}"] [data-ptfi="${certErr[0][3]}"]`)?.click();
      msg('Não foi salvo: ' + [...new Set(certErr.map(x => x[2]))].join(' ') + ' Corrija ou remova o certificado para salvar.'); return;
    }
    if (!parcial && faltas.length) {
      const [aba] = faltas[0]; mostrar(aba); validar(true); // marca de novo (abrir o Pré-Contrato pode redesenhar a tela)
      if (abaP && aba === abaP.aba && abaP.fi != null) document.querySelector(`#ptCorpo [data-ptp="${aba}"] [data-ptfi="${abaP.fi}"]`)?.click();
      else if (ctFi && aba === ctFi.aba) document.querySelector(`#ptCorpo [data-ptp="${aba}"] [data-ptfi="${ctFi.fi}"]`)?.click();
      msg(faltaTxt(faltas) + ' Para guardar assim mesmo, use "Salvar parcial".'); irParaFalta(faltas[0][1]); return;
    }
    // Cadastro direto: o salvar parcial já cria o card no TASK, então exige o mínimo para identificar o cliente:
    // Tipo de Base e, conforme o tipo, Nome do Posto + CNPJ da unidade (Simples) ou Nome da Central + CNPJ de cada filial (Central)
    if (parcial && C.direto) {
      const ess = faltas.filter(x => x[0] === 'base' && /^(Tipo de Base|Nome do Posto|Nome da Central|CNPJ da )/.test(x[1]));
      if (ess.length) {
        mostrar('base'); const corpo = document.getElementById('ptCorpo');
        ess.forEach(([, t]) => {
          const el = t === 'Tipo de Base' ? corpo.querySelector('[data-hk="tipoBase"]') : /^Nome/.test(t) ? corpo.querySelector('[data-hk="nome"]')
            : [...corpo.querySelectorAll('.ptfil tbody tr')].find(tr => 'CNPJ da ' + (C.pre.filiais[+tr.dataset.fi] || {}).cod === t)?.querySelector('[data-ff="cnpj"]');
          if (el) el.classList.add('erro');
        });
        irParaFalta(ess[0][1]);
        msg(faltaTxt(ess) + ' No cadastro direto, o salvar parcial precisa do Tipo de Base e ' + (C.pre.tipoBase === 'Central' ? 'do nome da Central e do CNPJ de cada filial.' : C.pre.tipoBase ? 'do CNPJ e do nome do posto.' : 'do CNPJ e do nome do posto ou da Central.'));
        return;
      }
    }
      // Salvar parcial com obrigatório vazio: guarda assim mesmo, mas mostra o que falta e leva até o campo
      // (de preferência um da tela aberta; senão, o primeiro que falta). Mesmo destaque do salvar final.
    const avisarFaltas = () => {
      const lib = liberadas(), abertas = lib ? faltas.filter(x => lib.has(painelDe(x[0])) || !ORDEM_IDS.has(painelDe(x[0]))) : faltas; // com a ordem obrigatória, só aponta para seção aberta
      const alvo = faltas.find(x => painelDe(x[0]) === C.aba) || abertas[0] || faltas[0];
      mostrar(alvo[0]); validar(true);
      if (abaP && alvo[0] === abaP.aba && abaP.fi != null) document.querySelector(`#ptCorpo [data-ptp="${alvo[0]}"] [data-ptfi="${abaP.fi}"]`)?.click();
      else if (ctFi && alvo[0] === ctFi.aba) document.querySelector(`#ptCorpo [data-ptp="${alvo[0]}"] [data-ptfi="${ctFi.fi}"]`)?.click();
      msg((C.direto ? 'Salvo parcial (o card já está no TASK como "Em preparação"). ' : 'Salvo parcial. ') + faltaTxt(faltas) + (lib && painelDe(alvo[0]) === primeiraAberta() ? ' Preencha os obrigatórios desta seção e salve para liberar a próxima.' : ' Preencha para usar o salvar final.')); irParaFalta(alvo[1]);
    };
    bt.disabled = true; document.querySelectorAll('#ptCorpo [data-ptparc]').forEach(x => { x.disabled = true; }); msg(parcial ? 'Salvando parcial…' : 'Salvando…');
    salvando = true; fecharDepois = false;
    try {
      const { F, db, pid, perfil } = C;
      await subirAnexos(F, db, raizC(), fila, msg);
      Object.values(C.anx).forEach(st => { st.novos = []; });
      const por = perfil.nome || perfil.email, filiais = P.filiais.map((f, j) => ({ cod: f.cod, tipo: f.tipo, cnpj: fmtCnpj(f.cnpj), razao: f.razao, cidade: f.cidade, uf: f.uf, ...(central && f.comPdv ? { comPdv: f.comPdv } : {}), ...(central && f.regime ? { regime: f.regime, regimeDe: f.regimeDe || '', regimeConf: f.regimeConf || '' } : {}), info: f.info && dig(f.info.cnpj) === dig(f.cnpj) ? f.info : (f.info && !f.info.cnpj ? f.info : null), dados: Object.keys(dadosFil[j]).length ? dadosFil[j] : (f.dados || null), f100: central && pedeF100() && f.cod === P.f100 }));
      const pre = { parcial: !!parcial, status: P.status || 'fut', dataBase: P.dataBase || '', start: P.start || '', modalidade: P.modalidade, implQuem: !C.direto && P.modalidade === 'Remoto' ? P.implQuem || '' : '', tipoBase: P.tipoBase, inclusao: P.inclusao, centralExistente: P.inclusao === 'Filial Nova em Central' ? P.centralExistente : '', potencial: P.potencial, nome: P.nome, f100: central && pedeF100() ? P.f100 : '', filiais, regimeConf: P.regimeConf || '' };
      // Campos legíveis do cabeçalho (o TASK e a mensagem usam este texto)
      const cab = { 'Data da Base': fmtD(pre.dataBase), 'Data do Start': fmtD(pre.start), 'Modalidade': SM ? SM.rotulo(pre.modalidade, pre.implQuem) : pre.modalidade, 'Tipo de Base': pre.tipoBase, 'Inclusão': pre.inclusao, 'Central que recebe a filial': pre.centralExistente, 'Cliente Potencial + de 5 Unidades': pre.potencial };
      cab[central ? 'Nome da Central' : 'Nome do Posto'] = pre.nome; if (central) { cab['Quantidade de Filiais'] = String(filiais.length); cab['F100'] = pre.f100; }
      cab[central ? 'Filiais' : 'Unidade'] = filiais.map(f => [f.cod, f.tipo, f.cnpj, f.razao, [f.cidade, f.uf].filter(Boolean).join(' - '), f.regime ? 'Regime: ' + f.regime : ''].filter(Boolean).join(' - ') + (f.f100 ? ' (F100)' : '')).join('\n');
      Object.keys(cab).forEach(k => { if (!cab[k]) delete cab[k]; });
      valores.base__fil = filiais;
      const secoes = [{ titulo: 'Status', labels: ['Data da Base', 'Data do Start', 'Modalidade'] }, { titulo: 'Base', labels: ['Tipo de Base', 'Inclusão', 'Central que recebe a filial', 'Cliente Potencial + de 5 Unidades'] }]
        // Conversão de Dados logo abaixo da Base, antes do Posto simples / Central (mesma ordem do formulário)
        .concat(blocosBase().map(b => ({ titulo: b.titulo, labels: b.campos.flatMap(c => [c.label, c.label + ' - ' + (c.detalhe || '')]) })))
        .concat([{ titulo: central ? 'Central' : 'Posto simples', labels: ['Nome da Central', 'Nome do Posto', 'Quantidade de Filiais', 'F100', 'Filiais', 'Unidade'] }]).concat(Object.keys(campos).some(k => /Configurar Pista\?$/.test(k)) ? [{ titulo: 'Pista', labels: Object.keys(campos).filter(k => /(Configurar Pista\?|Pista - [^]+)$/.test(k)) }] : []).concat(ps.map(s => ({ titulo: s.titulo, labels: s.campos.flatMap(c => [c.label, ...Object.values(c.cond || {}).flatMap(l => (l || []).map(x => x.label))]) })))
        .concat(C.e2 ? secs2Comp().filter(contabPorFil).map(sc => ({ titulo: tituloComp(sc.titulo) + ' (filiais)', labels: sc.campos.flatMap(c => [rotCt(sc, c.label)].concat(c.detalhe ? [rotCt(sc, c.label) + ' - ' + c.detalhe] : [])) })) : []);
      const libAntes = liberadas(), valOk = proxValOk(secsComFalta(vres));
      const doc = { pre, parcial: !!parcial, valores, campos: { ...cab, ...campos }, secoes, valOk: [...valOk], em: F.serverTimestamp(), por, porUid: perfil.uid, porEmail: perfil.email || '' };
      C.preFaltas = parcial ? [...new Set(faltas.map(x => String(x[1])))].slice(0, 12) : []; // 1.13.11: o card mostra o que falta
      if (C.direto) { await salvarDireto(doc, pre, e2Lido, parcial, por); if (parcial && faltas.length) avisarFaltas(); return; }
      await F.setDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados'), doc);
      // Pré-Contrato alterado: corrige o original e registra quem alterou
      if (C.e2) {
        const antes = C.e2.valores || {}, mud = []; const novosV = { ...antes };
        secs2().forEach(s => s.campos.forEach(c => { const k = 'e2:' + c.k, nv = e2Lido.valores[k] || ''; if (String(antes[c.k] || '') !== String(nv)) { mud.push(c.label); delete novosV[c.k + '__de']; if (nv) novosV[c.k] = nv; else delete novosV[c.k]; } const dk = c.k + '__det'; if (e2Lido.valores['e2:' + dk] !== undefined && antes[dk] !== e2Lido.valores['e2:' + dk]) novosV[dk] = e2Lido.valores['e2:' + dk]; }));
        if (mud.length) {
          const camposE2 = { ...(C.e2.campos || {}) }; secs2().forEach(s => s.campos.forEach(c => { if (!mud.includes(c.label)) return; const nv = e2Lido.legiveis[c.label]; if (nv) camposE2[c.label] = nv; else delete camposE2[c.label]; }));
          const alteracoes = (C.e2.alteracoes || []).concat([{ por, em: new Date().toISOString(), campos: mud }]).slice(-50);
          const rE2 = F.doc(db, 'propostas', pid, 'etapa2', 'resposta');
          if (C.e2.novo) await F.setDoc(rE2, { valores: novosV, campos: camposE2, alteracoes, semPre: 'aprovei' }, { merge: true }); // contrato da Aprovei: o cliente não enviou, o documento nasce aqui
          else await F.updateDoc(rE2, { valores: novosV, campos: camposE2, alteracoes });
          C.e2 = { ...C.e2, novo: false, valores: novosV, campos: camposE2, alteracoes };
        }
      }
      // Proposta: marca o passo 4 (o vendedor e o ADM podem; a equipe do TASK não altera a proposta)
      // Salvar parcial não conclui o passo nem mexe no card: fica como rascunho até o salvar final
      if (!parcial) try { await F.updateDoc(F.doc(db, 'propostas', pid), { e4Em: F.serverTimestamp(), e4Por: por, e4PorUid: perfil.uid }); } catch (e) {}
      // Salvar parcial depois do final: o passo 4 volta a ficar em aberto e o CRM deixa de mostrar a proposta como "No TASK"
      else if ((C.p && C.p.e4Em) || (C.e4 && C.e4.pre && !C.e4.parcial)) try { await F.updateDoc(F.doc(db, 'propostas', pid), { e4Em: null, e4PorUid: perfil.uid }); if (C.p) C.p.e4Em = null; } catch (e) { console.warn('Pré TASK: reabrir o passo 4', e); }
      // Modalidade diferente da que vale na proposta: registra lá também, para os pontos e o card seguirem a mesma (modalidade.js)
      let modFalhou = false;
      if (!parcial && SM && pre.modalidade) {
        const antes = SM.atual(C.p), novo = { mod: pre.modalidade, quem: pre.implQuem };
        if (!SM.igual(antes, novo)) try { const c = SM.campos(F, perfil, antes, novo).proposta; await F.updateDoc(F.doc(db, 'propostas', pid), c); C.p.implAj = { ...c.implAj, em: Date.now() }; SM.avisar(perfil, C.p, C.task, antes, novo); } catch (e) { modFalhou = true; console.warn('Pré TASK: modalidade na proposta', e); }
      }
      // Card do TASK: status, datas, modalidade, central e responsável pelo cadastro
      let taskOk = false;
      if (!parcial && (C.task || C.podeTask)) {
        try {
          const tid = (C.task && C.task.id) || pid;
          const up = { preOk: true, preFaltas: [], dataBase: pre.dataBase, start: pre.start, modalidade: pre.modalidade, modQuem: pre.implQuem, central: centralDoPre(pre), respCadastro: { uid: perfil.uid, nome: por, email: perfil.email || '' }, preSync: Date.now(), alteradoEm: F.serverTimestamp(), alteradoPor: por };
          const ref = F.doc(db, 'tasks', tid), ex = await F.getDoc(ref);
          // Ficha do cliente (Etapa 2): os dados do Pré TASK passam a morar também no card (o que os setores leem)
          const SPf = window.sgSetoresPre, fichaNova = SPf ? SPf.fichaDe(doc, 'proposta', up.preSync) : null;
          if (fichaNova) up.ficha = SPf.juntarFicha(fichaNova, ex.exists() ? ex.data().ficha : null);
          if (ex.exists() && !ex.data().removido) { await F.updateDoc(ref, up); taskOk = true; if (ex.data().preOk !== true && window.TK_aoPronto) window.TK_aoPronto(tid, ex.data().apelido || C.p.cliente || ''); }
          // Card ainda não existe (primeiro salvar final): cria agora, sem depender de alguém estar com o quadro do TASK aberto
          // 1.12.07.012: o Pré TASK pode ser salvo antes do aceite do contrato; o card só nasce no TASK depois do aceite
          else if (!ex.exists() && !C.task && C.p && C.p.ctAceitoEm && window.TK_criarDaProposta) { const n = await window.TK_criarDaProposta(pid); if (n) { taskOk = 'novo'; await F.updateDoc(ref, up); } }
        } catch (e) { console.warn('Pré TASK: card do TASK', e); }
      }
      // Salvar parcial depois de um salvar final: o card volta a mostrar "Pré TASK" (só esse campo muda)
      if (parcial && (C.task || C.podeTask)) {
        try { const ref = F.doc(db, 'tasks', (C.task && C.task.id) || pid), ex = await F.getDoc(ref); if (ex.exists() && !ex.data().removido) await F.updateDoc(ref, { preOk: false, preFaltas: C.preFaltas || [], preFaltasEm: Date.now() }); } catch (e) { console.warn('Pré TASK: card do TASK', e); }
      }
      C.e4 = { ...doc, em: { toDate: () => new Date() } }; C.valOk = valOk;
      const txtOk = 'Pré TASK salvo' + (taskOk === 'novo' ? ' e card criado no quadro do TASK.' : taskOk ? ' e card do TASK atualizado.' : !C.direto && C.p && !C.p.ctAceitoEm ? '. O card entra no TASK quando o cliente aceitar o contrato.' : '.') + (modFalhou ? ' Atenção: a modalidade não foi registrada na proposta. Salve de novo.' : '');
      if (C.aoSalvar && !parcial) C.aoSalvar(pre, txtOk);
      // "Salvar e enviar ao TASK" (aberto pela proposta): salvou, fecha a tela; o aviso aparece na lista de propostas
      if (!parcial && C.origem === 'proposta') { const dd = document.getElementById('ptDlg'); if (dd && dd.open) dd.close(); return; }
      colherCampos(); desenhar();
      // Ordem obrigatória: a seção aberta ficou completa e liberou a próxima, então já leva para ela
      const novas = libAntes ? [...(liberadas() || [])].filter(id => !libAntes.has(id)) : [];
      if (parcial && novas.length) { mostrar(novas[0]); msg(`Salvo. "${tituloNav(novas[0])}" foi liberada.`); return; }
      if (parcial && faltas.length) { avisarFaltas(); return; }
      msg(parcial ? 'Salvo parcial. Quando tudo estiver preenchido, use o salvar final.' : txtOk);
    } catch (err) { msg('Não foi possível salvar (' + (err.code || err.message) + ').'); }
    finally { salvando = false; if (fecharDepois) { fecharDepois = false; const dd = document.getElementById('ptDlg'); if (!dd || !dd.open) C = null; } bt.disabled = false; document.querySelectorAll('#ptCorpo [data-ptparc]').forEach(x => { x.disabled = false; }); }
  }
  // Cadastro direto: grava o Pré TASK dentro do próprio card do TASK (cria o card no primeiro salvar)
  async function salvarDireto(doc, pre, e2Lido, parcial, por) {
    const { F, db, perfil } = C, ref = F.doc(db, 'tasks', C.tid);
    const v2 = {}; Object.entries(e2Lido.valores || {}).forEach(([k, x]) => { if (x !== '' && x != null) v2[k.replace(/^e2:/, '')] = x; });
    const f1 = (pre.filiais || []).find(f => f.f100) || (pre.filiais || [])[0] || {};
    const vinc = (document.getElementById('ptVinc') || {}).value; if (vinc !== undefined) C.propostaVinc = vinc || '';
    const pv = (C.propostasLivres || []).find(x => x.id === C.propostaVinc);
    const card = {
      origem: 'direto', pre4: { ...doc, v2 }, preOk: !parcial, preFaltas: parcial ? (C.preFaltas || []) : [], preFaltasEm: Date.now(), preSync: Date.now(),
      apelido: pre.nome || C.p.cliente || f1.razao || '', razao: f1.razao || v2.razao || '', cnpj: dig(f1.cnpj || ''), cidade: f1.cidade || v2.cidade || '', uf: String(f1.uf || v2.uf || '').toUpperCase(),
      contato: v2.respNome || (C.task && C.task.contato) || '', email: v2.respEmail || v2.finEmail || (C.task && C.task.email) || '', fone: v2.respFone || (C.task && C.task.fone) || '',
      dataBase: pre.dataBase, start: pre.start, modalidade: pre.modalidade, central: centralDoPre(pre),
      respCadastro: { uid: perfil.uid, nome: por, email: perfil.email || '' }, propostaVinc: C.propostaVinc || '', propostaNumero: pv ? pv.numero || '' : '',
      alteradoEm: F.serverTimestamp(), alteradoPor: por
    };
    if (C.novo) Object.assign(card, { criado: F.serverTimestamp(), criadoPor: por, checklists: [], respStart: null, obs: '', status: 'fut', finalizado: false, stAuto: true });
    const jaPronto = !!(C.task && C.task.preOk === true);
    await F.setDoc(ref, card, { merge: true });
    // Ficha do cliente (Etapa 2): updateDoc troca o campo inteiro (o setDoc com merge manteria chaves que saíram)
    if (!parcial && window.sgSetoresPre) { const f = window.sgSetoresPre.juntarFicha(window.sgSetoresPre.fichaDe(doc, 'direto', card.preSync), C.task && C.task.ficha); if (f) { await F.updateDoc(ref, { ficha: f }); card.ficha = f; } }
    if (!parcial && !jaPronto && window.TK_aoPronto) window.TK_aoPronto(C.tid, card.apelido);
    C.novo = false; C.task = { ...(C.task || {}), ...card, id: C.tid };
    C.e4 = { ...doc, em: { toDate: () => new Date() } }; C.v2 = v2;
    document.getElementById('ptTit').textContent = 'Pré TASK · cadastro direto' + (card.apelido ? ' · ' + card.apelido : '');
    if (C.aoSalvar && !parcial) C.aoSalvar(pre);
    colherCampos(); desenhar();
    msg(parcial ? 'Salvo parcial. O card já está no TASK como "Em preparação".' : 'Cadastro salvo. O card está pronto para as equipes.');
  }
  // Central no formato do card do TASK
  function centralDoPre(pre) {
    if (!pre || !pre.tipoBase) return null;
    return { tipo: pre.tipoBase === 'Simples' ? 'simples' : 'central', nome: pre.nome || '', f100: pre.f100 || '', inclusao: pre.inclusao || '', centralExistente: pre.centralExistente || '', potencial: pre.potencial || '', filiais: (pre.filiais || []).map(f => ({ cod: f.cod, tipo: f.tipo, cnpj: f.cnpj, razao: f.razao || '', cidade: f.cidade || '', uf: f.uf || '', ...(f.comPdv ? { comPdv: f.comPdv } : {}), info: f.info || null, dados: f.dados || null, f100: !!f.f100 })) };
  }

  window.PreTask = { abrir, centralDoPre, migrar, STATUS };
})();

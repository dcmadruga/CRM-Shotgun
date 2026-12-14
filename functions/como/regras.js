// Entrar como outro usuário (ADM): regras puras, sem Firebase, para os testes (teste/como.teste.js).
'use strict';

const ehAdm = u => !!u && (u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.includes('adm')));
const idOk = id => typeof id === 'string' && id.length > 0 && id.length <= 128 && !id.includes('/');
// Quanto tempo depois de entrar o "Voltar para o ADM" ainda funciona sem senha. Depois disso, o ADM entra de novo com a senha dele.
const VOLTA_HORAS = 12;

// Quem chama (token + usuarios/{uid}) pode entrar como o alvo (usuarios/{alvo})? Devolve o texto do erro, ou '' quando pode.
function podeEntrar({ token, uid, eu, alvoId, alvo }) {
  if (!uid) return 'Entre no Shotgun para continuar.';
  if (token && token.comoAdm) return 'Você já está vendo o app como outro usuário. Volte para o ADM antes de entrar como outra pessoa.';
  if (!eu || eu.ativo !== true || !ehAdm(eu)) return 'Só o administrador pode entrar como outro usuário.';
  if (!idOk(alvoId)) return 'Usuário não informado.';
  if (alvoId === uid) return 'Esse usuário é você.';
  if (!alvo) return 'Usuário não encontrado.';
  if (alvo.excluido === true) return 'Esse usuário foi excluído.';
  if (alvo.ativo !== true) return 'Esse usuário está bloqueado ou desativado. Libere o acesso antes de entrar como ele.';
  if (ehAdm(alvo)) return 'Não é possível entrar como outro administrador.';
  return '';
}

// A sessão "vendo como" pode voltar para o ADM que a abriu? Devolve o texto do erro, ou '' quando pode.
function podeVoltar({ token, adm, agoraSeg }) {
  if (!token || !idOk(token.comoAdm)) return 'Esta sessão não foi aberta pelo "Entrar como". Saia e entre com o seu e-mail e senha.';
  const em = Number(token.comoEm) || 0;
  if (!em || agoraSeg - em > VOLTA_HORAS * 3600) return 'O acesso de volta expirou. Saia e entre de novo com o seu e-mail e senha.';
  if (!adm || adm.ativo !== true || !ehAdm(adm)) return 'O administrador que abriu esta sessão não tem mais acesso.';
  return '';
}

// O ADM pode definir a senha temporária do alvo (usuarios/{alvo})? Devolve o texto do erro, ou '' quando pode.
function podeSenhaTemp({ token, uid, eu, alvoId, alvo, senha }) {
  if (!uid) return 'Entre no Shotgun para continuar.';
  if (token && token.comoAdm) return 'Você está vendo o app como outro usuário. Volte para o ADM antes de definir senhas.';
  if (!eu || eu.ativo !== true || !ehAdm(eu)) return 'Só o administrador pode definir a senha temporária.';
  if (!idOk(alvoId)) return 'Usuário não informado.';
  if (alvoId === uid) return 'Para a sua própria senha, use "Esqueci minha senha".';
  if (!alvo) return 'Usuário não encontrado.';
  if (alvo.excluido === true) return 'Esse usuário foi excluído.';
  if (typeof senha !== 'string' || senha.trim().length < 6) return 'A senha temporária precisa ter pelo menos 6 caracteres.';
  if (senha.length > 128) return 'A senha temporária pode ter no máximo 128 caracteres.';
  return '';
}

const papelTxt = u => {
  const ps = Array.isArray(u && u.papeis) && u.papeis.length ? u.papeis : [(u && u.papel) || 'vendedor'];
  const nomes = { adm: 'ADM', vendedor: 'Vendedor', task: 'TASK', gerente: 'Gerente' };
  return ps.map(p => nomes[p] || p).join(', ');
};

module.exports = { ehAdm, idOk, podeEntrar, podeVoltar, podeSenhaTemp, papelTxt, VOLTA_HORAS };

// parte do login que se mantem (usado em todas as paginas)
// o token fica salvo no localStorage, entao continua logado mesmo fechando o navegador

const API = "http://127.0.0.1:5000"

function pegarToken() {
    return localStorage.getItem("token")
}

function salvarSessao(token, username) {
    localStorage.setItem("token", token)
    localStorage.setItem("username", username)
}

function limparSessao() {
    localStorage.removeItem("token")
    localStorage.removeItem("username")
}

// fetch que ja manda o token junto
async function api(caminho, metodo = "GET", corpo = null) {
    const opcoes = {
        method: metodo,
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + pegarToken()
        }
    }
    if (corpo) {
        opcoes.body = JSON.stringify(corpo)
    }
    try {
        const resposta = await fetch(API + caminho, opcoes)
        const dados = await resposta.json()
        return { ok: resposta.ok, dados: dados }
    } catch (e) {
        // servidor desligado ou resposta que nao e JSON
        console.log("Erro na API", e)
        return { ok: false, offline: true, dados: { erro: "Não foi possível falar com o servidor. O api.py está rodando?" } }
    }
}

// pergunta pro servidor se o token ainda vale; devolve o username ou null
async function verificarLogin() {
    if (!pegarToken()) return null
    const r = await api("/eu")
    if (r.ok) return r.dados.username
    if (r.offline) return null   // servidor fora: nao apaga o login
    limparSessao()
    return null
}

async function sair() {
    await api("/logout", "POST")
    limparSessao()
    window.location.href = "index.html"
}

// mostra "Logado como X" no menu de qualquer pagina
async function atualizarMenu() {
    const area = document.getElementById("usuario-menu")
    if (!area) return null

    const username = await verificarLogin()
    if (username) {
        // textContent no nome pra ninguem conseguir injetar HTML pelo username
        area.innerHTML = `Logado como <b></b> <button onclick="sair()">Sair</button>`
        area.querySelector("b").textContent = username
    } else {
        area.innerHTML = `<a href="index.html#register">Entrar</a>`
    }
    return username
}

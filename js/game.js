// parte do chess

const PECAS = {
    "K": "♔", "Q": "♕", "R": "♖", "B": "♗", "N": "♘", "P": "♙",
    "k": "♚", "q": "♛", "r": "♜", "b": "♝", "n": "♞", "p": "♟"
}
const COLUNAS = "abcdefgh"

let selecionada = null   // casa clicada primeiro, ex: "e2"
let fenAtual = ""
let ultimoLance = null   // ex: "e7e5" pra destacar
let esperando = false    // true enquanto o bot pensa
let ultimoEstado = null  // ultima resposta do servidor

async function carregar() {
    atualizarMenu()

    const r = await api("/jogo")
    if (r.offline) {
        document.getElementById("status").textContent = r.dados.erro
        return
    }
    if (!r.ok) {
        alert("Faça login para jogar!")
        window.location.href = "index.html#register"
        return
    }
    atualizarTela(r.dados)
}

function atualizarTela(dados) {
    ultimoEstado = dados
    fenAtual = dados.fen
    desenhar(fenAtual)

    const status = document.getElementById("status")
    if (dados.fim) {
        if (dados.resultado == "1-0") status.textContent = "Fim de jogo: você venceu! 🍕"
        else if (dados.resultado == "0-1") status.textContent = "Fim de jogo: o Stockfish venceu."
        else status.textContent = "Fim de jogo: empate."
    } else if (dados.xeque) {
        status.textContent = "Xeque! Sua vez."
    } else {
        status.textContent = "Sua vez (brancas)."
    }
}

// transforma o FEN em matriz 8x8
// ex: "rnbqkbnr/pppppppp/8/..." -> [["r","n",...], ["p","p",...], ["","",...]]
function fenParaMatriz(fen) {
    const linhas = fen.split(" ")[0].split("/")
    const matriz = []

    for (const linha of linhas) {
        const fileira = []
        for (const c of linha) {
            if (c >= "1" && c <= "8") {
                for (let i = 0; i < Number(c); i++) fileira.push("")
            } else {
                fileira.push(c)
            }
        }
        matriz.push(fileira)
    }
    return matriz
}

function desenhar(fen) {
    const tabuleiro = document.getElementById("tabuleiro")
    tabuleiro.innerHTML = ""
    const matriz = fenParaMatriz(fen)

    // laço duplo criando 64 divs dentro de #tabuleiro
    for (let linha = 0; linha < 8; linha++) {
        for (let coluna = 0; coluna < 8; coluna++) {
            const casa = document.createElement("div")
            const nome = COLUNAS[coluna] + (8 - linha)   // ex: "e4"
            const peca = matriz[linha][coluna]

            casa.className = "casa " + ((linha + coluna) % 2 == 0 ? "clara" : "escura")
            if (nome == selecionada) casa.classList.add("selecionada")
            if (ultimoLance && (ultimoLance.slice(0, 2) == nome || ultimoLance.slice(2, 4) == nome)) {
                casa.classList.add("ultimo")
            }

            casa.textContent = PECAS[peca] || ""
            casa.onclick = () => clicar(nome, peca)
            tabuleiro.appendChild(casa)
        }
    }
}

function clicar(nome, peca) {
    if (esperando) return

    const ehMinha = peca != "" && peca == peca.toUpperCase()  // brancas = maiusculas

    if (selecionada == null) {
        if (ehMinha) selecionada = nome
    } else if (ehMinha) {
        selecionada = (selecionada == nome) ? null : nome   // troca de peça
    } else {
        const origem = selecionada
        selecionada = null
        mover(origem, nome)
        return
    }
    desenhar(fenAtual)
}

async function mover(origem, destino) {
    esperando = true
    document.getElementById("status").textContent = "Stockfish pensando..."

    const r = await api("/jogo/mover", "POST", { origem: origem, destino: destino })
    esperando = false

    if (r.ok) {
        ultimoLance = r.dados.lance_bot || (origem + destino)
        atualizarTela(r.dados)
    } else {
        alert(r.dados.erro)
        if (ultimoEstado) atualizarTela(ultimoEstado)
    }
}

async function novoJogo() {
    const nivel = document.getElementById("nivel").value
    const r = await api("/jogo/novo", "POST", { nivel: Number(nivel) })
    if (!r.ok) {
        alert(r.dados.erro)
        return
    }
    selecionada = null
    ultimoLance = null
    atualizarTela(r.dados)
}

carregar()

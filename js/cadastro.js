id_username = document.getElementById("username")
id_senha = document.getElementById("senha")

function verificar(){
    username = id_username.value
    senha = id_senha.value

    tudo_certo = true

    if (username == ''){
        alert("Preencha o username.")
        id_username.style.backgroundColor = "red"
        tudo_certo = false
    }

    if (senha == ''){
        alert("Preencha o senha.")
        id_senha.style.backgroundColor = "red"
        tudo_certo = false
    }

    return tudo_certo
}

async function cadastrar(){
    if (!verificar()) return

    const r = await api("/cadastro", "POST", { username: username, senha: senha })

    if (r.ok) {
        salvarSessao(r.dados.token, r.dados.username)
        alert("Conta registrada com sucesso, logando...")
        window.location.href = "game.html"
    } else {
        alert(r.dados.erro)
    }
}

async function entrar(){
    if (!verificar()) return

    const r = await api("/login", "POST", { username: username, senha: senha })

    if (r.ok) {
        salvarSessao(r.dados.token, r.dados.username)
        window.location.href = "game.html"
    } else {
        alert(r.dados.erro)
    }
}

function voltar(id){
    document.getElementById(id).style.backgroundColor = "white"
}

// se ja estiver logado, esconde o formulario
async function iniciar(){
    const logado = await atualizarMenu()
    if (logado) {
        document.getElementById("formulario").style.display = "none"
        document.getElementById("ja-logado").style.display = "block"
        document.getElementById("nome-logado").textContent = logado
    }
}

iniciar()

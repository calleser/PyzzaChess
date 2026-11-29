from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import chess
import chess.engine
import json
import os
import secrets
import shutil

app = Flask(__name__)
CORS(app)

# os arquivos ficam na mesma pasta do api.py, nao importa de onde rodar
PASTA = os.path.dirname(os.path.abspath(__file__))
ARQUIVO = os.path.join(PASTA, "cadastro.json")
ARQUIVO_SESSOES = os.path.join(PASTA, "sessoes.json")

# caminho do stockfish: usa a variavel STOCKFISH_PATH ou procura no sistema
STOCKFISH = os.environ.get("STOCKFISH_PATH") or shutil.which("stockfish") or "/usr/games/stockfish"

# uma partida por usuario: {username: {"tabuleiro": chess.Board, "nivel": int}}
partidas = {}


# ---------------- arquivos json ----------------

def ler_json(caminho, padrao):
    if os.path.exists(caminho):
        with open(caminho, "r") as a:
            return json.load(a)
    return padrao


def salvar_json(caminho, dados):
    with open(caminho, "w") as a:
        json.dump(dados, a, indent=2)


def buscar_usuario(username):
    for usuario in ler_json(ARQUIVO, []):
        if usuario["username"] == username:
            return usuario
    return None


def usuario_logado():
    # o front manda o token no header: Authorization: Bearer <token>
    cabecalho = request.headers.get("Authorization", "")
    token = cabecalho.replace("Bearer ", "")
    sessoes = ler_json(ARQUIVO_SESSOES, {})
    return sessoes.get(token)


def criar_sessao(username):
    token = secrets.token_hex(16)
    sessoes = ler_json(ARQUIVO_SESSOES, {})
    sessoes[token] = username
    salvar_json(ARQUIVO_SESSOES, sessoes)
    return token


# ---------------- cadastro e login ----------------

@app.route("/cadastro", methods=["POST"])
def adicionar_usuario():
    dados = request.get_json()
    username = (dados.get("username") or "").strip()
    senha = dados.get("senha") or ""

    if username == "" or senha == "":
        return jsonify({"erro": "Preencha username e senha"}), 400

    if buscar_usuario(username):
        return jsonify({"erro": "Esse username ja existe"}), 409

    usuarios = ler_json(ARQUIVO, [])
    # nunca salvar a senha pura, so o hash
    usuarios.append({"username": username, "senha": generate_password_hash(senha)})
    salvar_json(ARQUIVO, usuarios)

    # ja loga direto depois de cadastrar
    token = criar_sessao(username)
    return jsonify({"mensagem": "Usuario cadastrado", "token": token, "username": username}), 201


@app.route("/login", methods=["POST"])
def login():
    dados = request.get_json()
    username = (dados.get("username") or "").strip()
    senha = dados.get("senha") or ""

    usuario = buscar_usuario(username)
    if not usuario or not check_password_hash(usuario["senha"], senha):
        return jsonify({"erro": "Username ou senha incorretos"}), 401

    token = criar_sessao(username)
    return jsonify({"mensagem": "Logado", "token": token, "username": username})


@app.route("/eu", methods=["GET"])
def quem_sou_eu():
    username = usuario_logado()
    if not username:
        return jsonify({"erro": "Nao logado"}), 401
    return jsonify({"username": username})


@app.route("/logout", methods=["POST"])
def logout():
    token = request.headers.get("Authorization", "").replace("Bearer ", "")
    sessoes = ler_json(ARQUIVO_SESSOES, {})
    sessoes.pop(token, None)
    salvar_json(ARQUIVO_SESSOES, sessoes)
    return jsonify({"mensagem": "Deslogado"})


# ---------------- xadrez ----------------

def pegar_partida(username):
    if username not in partidas:
        partidas[username] = {"tabuleiro": chess.Board(), "nivel": 3}
    return partidas[username]


def estado(tabuleiro, lance_bot=None):
    resultado = None
    if tabuleiro.is_game_over():
        resultado = tabuleiro.result()  # "1-0", "0-1" ou "1/2-1/2"

    return {
        "fen": tabuleiro.fen(),
        "vez": "brancas" if tabuleiro.turn == chess.WHITE else "pretas",
        "xeque": tabuleiro.is_check(),
        "fim": tabuleiro.is_game_over(),
        "resultado": resultado,
        "lance_bot": lance_bot,
    }


def jogada_do_bot(tabuleiro, nivel):
    # abre o stockfish, pede um lance e fecha
    with chess.engine.SimpleEngine.popen_uci(STOCKFISH) as engine:
        # Skill Level vai de 0 (bem fraco) a 20 (maximo)
        engine.configure({"Skill Level": nivel})
        resultado = engine.play(tabuleiro, chess.engine.Limit(time=0.1, depth=nivel + 1))
    return resultado.move


@app.route("/jogo", methods=["GET"])
def ver_jogo():
    username = usuario_logado()
    if not username:
        return jsonify({"erro": "Faca login para jogar"}), 401

    partida = pegar_partida(username)
    return jsonify(estado(partida["tabuleiro"]))


@app.route("/jogo/novo", methods=["POST"])
def novo_jogo():
    username = usuario_logado()
    if not username:
        return jsonify({"erro": "Faca login para jogar"}), 401

    dados = request.get_json(silent=True) or {}
    try:
        nivel = int(dados.get("nivel", 3))
    except (TypeError, ValueError):
        nivel = 3
    nivel = max(0, min(20, nivel))

    partidas[username] = {"tabuleiro": chess.Board(), "nivel": nivel}
    return jsonify(estado(partidas[username]["tabuleiro"]))


@app.route("/jogo/mover", methods=["POST"])
def mover():
    username = usuario_logado()
    if not username:
        return jsonify({"erro": "Faca login para jogar"}), 401

    partida = pegar_partida(username)
    tabuleiro = partida["tabuleiro"]
    dados = request.get_json()

    if tabuleiro.is_game_over():
        return jsonify({"erro": "A partida acabou, comece uma nova"}), 400

    # monta o lance com origem + destino, ex: "e2" + "e4" = "e2e4"
    try:
        lance = chess.Move.from_uci(dados["origem"] + dados["destino"])
    except (KeyError, ValueError):
        return jsonify({"erro": "Lance mal formatado"}), 400

    # peao chegando na ultima fileira vira dama automaticamente
    peca = tabuleiro.piece_at(lance.from_square)
    if peca and peca.piece_type == chess.PAWN and chess.square_rank(lance.to_square) in (0, 7):
        lance.promotion = chess.QUEEN

    if lance not in tabuleiro.legal_moves:
        return jsonify({"erro": "Lance invalido"}), 400

    tabuleiro.push(lance)

    # se o jogo nao acabou, o bot responde
    lance_bot = None
    if not tabuleiro.is_game_over():
        try:
            movimento = jogada_do_bot(tabuleiro, partida["nivel"])
        except FileNotFoundError:
            tabuleiro.pop()  # desfaz o lance do jogador
            return jsonify({"erro": "Stockfish nao encontrado no servidor. Instale com: sudo apt install stockfish"}), 500
        tabuleiro.push(movimento)
        lance_bot = movimento.uci()

    return jsonify(estado(tabuleiro, lance_bot))


if __name__ == "__main__":
    app.run(debug=True, port=5000)

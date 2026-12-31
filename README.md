# Minha Guitarra

App para estudar e organizar o material de guitarra: teoria, cifras lidas do PDF (com tom, desenho dos acordes, karaokê e sugestão de escalas), afinador, repertório e escala.

No celular, abra o endereço do site e use **Adicionar à Tela de Início**.
Seus PDFs, músicas e datas ficam guardados só no seu aparelho.

**Convidados (opcional):** com um projeto no Supabase (rode `nuvem.sql` e preencha `url` e `chave` em `src/nuvem.js`), o dono envia as cifras e convida pessoas. Aulas, agenda e áudios nunca são enviados.

Para mexer no app: edite `src/` e rode `python3 montar.py`. A leitura de PDF usa o pdf.js (`vendor/LICENSE`).

## Créditos

As amostras de guitarra em `sons/` são da [Karoryfer](https://www.karoryfer.com/karoryfer-samples), via [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), sob [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/). Foram encurtadas e convertidas para mono.

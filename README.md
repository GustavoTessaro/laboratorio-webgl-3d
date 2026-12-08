<div align="center">

# 🧊 Laboratório WebGL 3D

### Explore, personalize e compartilhe cenas tridimensionais diretamente no navegador.

Uma aplicação web interativa para experimentar conceitos de **Computação Gráfica**, com manipulação de objetos 3D e **colaboração multiusuário em tempo real**.

[![Three.js](https://img.shields.io/badge/Three.js-WebGL-111827?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript)
[![Vite](https://img.shields.io/badge/Vite-Frontend-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![.NET](https://img.shields.io/badge/.NET-10-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Azure](https://img.shields.io/badge/Microsoft_Azure-Deploy-0078D4?style=for-the-badge)](https://azure.microsoft.com/)

[![Versão](https://img.shields.io/badge/Versão-2.2.0-16A34A?style=for-the-badge)](https://purple-water-0ebaab710.3.azurestaticapps.net/release.json)
[![SignalR](https://img.shields.io/badge/SignalR-Tempo_real-512BD4?style=for-the-badge)](https://learn.microsoft.com/aspnet/core/signalr/introduction)
[![Testes](https://img.shields.io/badge/Testes-296_aprovados-16A34A?style=for-the-badge)](#-testes-e-validação)

**[🚀 Acessar o laboratório](https://purple-water-0ebaab710.3.azurestaticapps.net/)** · **[📁 Código-fonte](https://github.com/GustavoTessaro/laboratorio-webgl-3d)**

</div>

---

## 📖 Sobre o projeto

O **Laboratório WebGL 3D** é um ambiente didático de experimentação gráfica no navegador. Nele, é possível criar e personalizar objetos tridimensionais, explorar transformações geométricas e observar os resultados diretamente na cena.

O projeto também conta com uma sala compartilhada: diferentes participantes podem acessar o laboratório e acompanhar alterações na cena por meio de uma conexão em tempo real.

O laboratório foi pensado para aproximar a teoria da prática: cada alteração visual permite observar conceitos matemáticos e gráficos, enquanto a ajuda contextual apresenta exemplos de implementação em Three.js.

## 📊 O laboratório em números

<div align="center">

| Geometrias | Texturas | Shaders | Tipos de luz | Partículas | Trajetórias |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **15** | **8** | **6** | **5** | **4** | **5** |
| **Modelos públicos** | **Ambientes** | **Idiomas** | **Tópicos didáticos** | **Testes** | **Migrations** |
| **3** | **7** | **5** | **14** | **296** | **12** |

</div>

## ✨ Funcionalidades

| Recurso | Descrição |
| --- | --- |
| 🧱 **Objetos 3D** | Criação de 15 tipos de geometria, incluindo Revolução e Extrusão. |
| 🖱️ **Interação com a cena** | Seleção de objetos, navegação pela câmera, órbita e zoom. |
| 📐 **Transformações** | Movimentação, rotação e redimensionamento dos objetos. |
| 🎨 **Personalização** | Alteração de cores, aparência e materiais dos objetos. |
| 💡 **Iluminação** | Ajustes visuais de iluminação para explorar a percepção tridimensional. |
| 📋 **Gerenciamento** | Duplicação e exclusão de objetos, além de cópia e aplicação de propriedades. |
| 👥 **Colaboração em tempo real** | Participantes na mesma sala acompanham alterações compartilhadas. |
| 🔄 **Reconexão** | Tratamento de estados de conexão e recuperação da participação na sala. |
| 💻 **Modo local** | Possibilidade de utilizar o laboratório sem entrar na colaboração. |
| 🧩 **Modelagem procedural** | Edição numérica e gráfica dos pontos de Revolução e Extrusão. |
| 🖼️ **Texturas e UV** | Oito texturas, com repetição, rotação e deslocamento. |
| 🧬 **Shaders** | Seis efeitos gráficos com exemplos GLSL. |
| ✨ **Partículas** | Fonte, chuva, neve e galáxia. |
| 🛤️ **Trajetórias** | Movimento circular, elíptico, helicoidal, Bézier e Catmull-Rom. |
| 📦 **Modelos 3D** | Catálogo público e importação local de GLB/glTF compatíveis. |
| 🌍 **Física e gravidade** | Queda, restituição, colisão com o piso, repouso e controle da simulação. |
| 🔍 **Inspetor** | Geometria, hierarquia, matrizes, limites espaciais e indicadores de desempenho. |
| 🏞️ **Ambientes** | Sete cenas predefinidas para experimentação. |
| 🔑 **Salas temporárias** | Criação de espaços independentes e convites por código ou link. |
| 💾 **Importação e exportação** | Cenas em JSON, schema 2 com leitura do schema 1. |
| 💬 **Chats** | Global e por sala habilitados na hospedagem atual, com histórico temporário em memória. |
| 🌐 **Internacionalização** | Cinco idiomas, com troca sem recarregar a página. |
| 🎓 **Ajuda educacional** | Explicações contextuais e exemplos de código em 14 tópicos. |

### 🧱 Geometrias e modelagem

<details>
<summary><b>Conheça as 15 geometrias disponíveis</b></summary>

| Grupo | Geometrias |
| --- | --- |
| Formas convencionais | Cubo, esfera, pirâmide, toroide, cilindro, cone, plano e cápsula |
| Poliedros | Tetraedro, octaedro, dodecaedro e icosaedro |
| Formas avançadas | Nó toroidal, Revolução e Extrusão |

- **Revolução:** geração de uma superfície a partir da rotação de um perfil, com exemplos como vaso, garrafa, taça e peão.
- **Extrusão:** geração de volume a partir de um contorno bidimensional, com exemplos como estrela, coração e engrenagem.
- Os editores permitem arrastar pontos, ajustar valores numéricos, visualizar prévias e confirmar ou cancelar alterações.

</details>

### 🎨 Materiais, texturas e shaders

<details>
<summary><b>Explore os recursos de aparência</b></summary>

| Material | Conceito |
| --- | --- |
| Basic | Aparência independente da iluminação |
| Phong | Reflexão especular e iluminação clássica |
| Standard | Renderização baseada em propriedades físicas (PBR) |
| Shader | Aparência programável com GLSL |

**Texturas:** madeira, tijolo, mármore, pedra, metal, concreto, tecido e grade UV.

**Shaders:** gradiente, onda de vértices, xadrez, Fresnel, lava e holograma.

A personalização inclui cor, opacidade, wireframe e parâmetros específicos dos materiais. A iluminação oferece luz ambiente, hemisférica, direcional, pontual e spot, além de controles de sombras.

</details>

### 📦 Modelos 3D

O catálogo inclui **Farol modular, Pórtico de blocos e Satélite**. Os modelos públicos podem receber personalizações de materiais, tonalidade, opacidade, texturas, UV e shaders compatíveis, com restauração da aparência original e isolamento entre instâncias.

Também é possível importar modelos particulares estáticos em GLB ou glTF autocontido compatível. Esses arquivos permanecem locais no navegador e não são enviados ao servidor nem incluídos nas exportações de cena. A onda de vértices não está disponível para modelos importados.

### 🛤️ Movimento, partículas e gravidade

Além da rotação animada, o laboratório oferece cinco trajetórias e editores planares para curvas Bézier e Catmull-Rom (XY, XZ e YZ). Os efeitos de partículas incluem fonte, chuva, neve e galáxia.

A simulação de gravidade utiliza integração numérica com passo fixo e permite experimentar diferentes acelerações:

| Preset | Gravidade (m/s²) |
| --- | ---: |
| Lua | 1,62 |
| Marte | 3,73 |
| Terra | 9,81 |
| Netuno | 11,27 |
| Júpiter | 25,92 |
| Personalizada | 0 a 30 |

É possível ajustar a restituição, habilitar a colisão com o piso, reproduzir, pausar e restaurar a simulação. A transformação base permanece preservada. Em colaboração, a configuração física é compartilhada, mas a execução da simulação é independente em cada navegador.

> A física é uma demonstração didática de queda e colisão aproximada com o piso, não um motor completo de corpos rígidos. Gravidade e trajetória são configurações mutuamente exclusivas no mesmo objeto.

### 🎓 Aprendizado integrado à interface

A ajuda contextual apresenta explicações, exemplos JavaScript/Three.js, trechos GLSL quando pertinentes e referências à documentação oficial. Os exemplos acompanham os parâmetros relevantes da cena.

<details>
<summary><b>Veja os 14 tópicos educacionais</b></summary>

| | | |
| --- | --- | --- |
| Geometria | Transformações | Câmera |
| Materiais | Texturas | Shaders |
| Iluminação | Partículas | Animação |
| Trajetórias | Modelos 3D | Inspetor |
| Cena | Física e gravidade | |

</details>

### 🌐 Internacionalização

| Idioma | Código |
| --- | --- |
| 🇧🇷 Português (Brasil) | `pt-BR` |
| 🇺🇸 Inglês | `en-US` |
| 🇪🇸 Espanhol | `es` |
| 🇫🇷 Francês | `fr` |
| 🇩🇪 Alemão | `de` |

A preferência é armazenada no navegador. A troca de idioma preserva a cena, a seleção e a conexão colaborativa. Os catálogos incluem controles, mensagens e conteúdo educacional.

## 👥 Colaboração em tempo real

| Modo | Características |
| --- | --- |
| Individual | Experimentação local sem necessidade de ingressar em uma sala |
| Sala pública | Espaço compartilhado permanente |
| Sala temporária | Espaço independente, criado vazio, a partir da cena atual ou de um JSON |

As salas temporárias permitem convites por código ou link, edição compartilhada e exportação. O criador pode substituir a cena completa ou encerrar a sala. A duração máxima é de 24 horas, com expiração por duas horas consecutivas de inatividade sem participantes.

O SignalR oferece WebSockets, Server-Sent Events e Long Polling. As edições confirmadas são persistidas; prévias de gestos e fases locais de animação não substituem o estado confirmado.

### 💬 Comunicação entre participantes

O projeto implementa dois canais: **Global**, independente da sala gráfica, e **Sala**, restrito aos participantes admitidos naquela sala. Há histórico, mensagens não lidas e recuperação após reconexão. As mensagens ficam em memória, com retenção de até 24 horas e 100 mensagens por canal, sem persistência de histórico no SQL.

> Os chats Global e da Sala estão habilitados na Azure. O Chat Global pode ser usado sem ingressar em uma sala gráfica.

### 💾 Cenas e arquivos

O formato JSON permite exportar e importar cenas, incluindo configurações confirmadas de geometria, aparência, iluminação, partículas, trajetórias e física. A versão atual utiliza schema 2 e aceita arquivos schema 1. Arquivos particulares, credenciais, mensagens de chat e poses físicas transitórias não integram a exportação.

## 🖼️ Visão geral

A interface é dividida em duas áreas principais:

- **Cena 3D:** espaço de visualização e interação com os objetos.
- **Painel de controles:** ferramentas para adicionar, selecionar e personalizar elementos da cena.

O painel organiza os controles em seis categorias:

| Categoria | Recursos |
| --- | --- |
| Cena | Objetos, ambientes de criação, arquivos e salas |
| Objeto | Transformações, geometria, materiais e aparência |
| Ambiente | Iluminação, sombras, ambientes e partículas |
| Movimento | Rotação, trajetórias e gravidade |
| Câmera | Perspectiva, projeção ortográfica, enquadramento e vistas |
| Inspetor | Propriedades geométricas, matrizes e auxiliares visuais |

<!-- Adicione as capturas reais do projeto nos blocos abaixo e remova os comentários quando estiverem disponíveis. -->
<details>
<summary><b>🖼️ Interface e ambientes</b></summary>

<!-- ![Interface do laboratório](CAMINHO_DA_CAPTURA) -->

[Abrir o laboratório para explorar a interface](https://purple-water-0ebaab710.3.azurestaticapps.net/)

</details>

<details>
<summary><b>🧩 Modelagem, materiais e modelos 3D</b></summary>

<!-- ![Modelagem e personalização](CAMINHO_DA_CAPTURA) -->

Explore os editores de pontos e os controles de aparência na categoria Objeto.

</details>

<details>
<summary><b>🌍 Física, trajetórias e ajuda educacional</b></summary>

<!-- ![Física e ajuda contextual](CAMINHO_DA_CAPTURA) -->

Explore a categoria Movimento e os exemplos de código da ajuda contextual.

</details>

## 🛠️ Tecnologias

| Camada | Tecnologias | Responsabilidade |
| --- | --- | --- |
| **Frontend** | JavaScript, HTML, CSS, Vite | Interface, interação e construção da aplicação web. |
| **Gráficos 3D** | Three.js e WebGL | Renderização e manipulação da cena tridimensional. |
| **Backend** | ASP.NET Core (.NET 10) | Serviços da aplicação e suporte à colaboração. |
| **Tempo real** | ASP.NET Core SignalR | Comunicação entre os participantes conectados. |
| **Persistência** | Entity Framework Core, SQLite e Azure SQL | Acesso e persistência de dados no backend. |
| **Hospedagem** | Azure Static Web Apps e Azure App Service | Publicação do frontend e da API. |
| **Automação** | GitHub Actions | Build e implantação da aplicação. |

## 🏗️ Arquitetura

```mermaid
flowchart TD
    U[Usuários no navegador] --> F[Frontend: Vite + Three.js]
    F <-->|SignalR / HTTPS| B[Backend: ASP.NET Core]
    B --> D[(Azure SQL)]
    B -.-> C[Chat em memória - opcional]
    F --> G[Renderização e simulação local]
    F -.-> SWA[Azure Static Web Apps]
    B -.-> APP[Azure App Service]
```

A renderização da cena acontece no navegador. A comunicação entre os participantes utiliza o **SignalR**, enquanto o backend é responsável pelos serviços e pela integração com a camada de persistência.

### Organização do repositório

```text
laboratorio-webgl-3d/
├── src/                         # Interface e lógica do frontend
│   ├── graphics/                # Recursos gráficos
│   ├── education/               # Ajuda e exemplos didáticos
│   └── i18n/                    # Internacionalização
├── public/                      # Assets estáticos
│   ├── textures/                # Texturas
│   └── models/                  # Modelos públicos
├── tests/                       # Testes JavaScript
├── backend/
│   ├── Laboratorio.Collaboration/
│   └── Laboratorio.Collaboration.Tests/
├── docs/                        # Requisitos, arquitetura e validação
└── .github/                     # Automação e verificação de releases
```

## 🚀 Executando localmente

### Pré-requisitos

- [Node.js](https://nodejs.org/) 22 (recomendado) e npm instalados.
- Git instalado.
- Para testar a colaboração com o backend localmente, o [SDK .NET 10](https://dotnet.microsoft.com/download/dotnet/10.0).

### 1. Clone o repositório

```bash
git clone https://github.com/GustavoTessaro/laboratorio-webgl-3d.git
cd laboratorio-webgl-3d
```

### 2. Instale as dependências

```bash
npm ci
```

### 3. Inicie o frontend

```bash
npm run dev -- --port 5173 --strictPort
```

Abra [http://localhost:5173](http://localhost:5173) no navegador.

### 4. Configure a colaboração (opcional)

Em um segundo terminal, na raiz do repositório, execute:

```bash
dotnet run --project backend/Laboratorio.Collaboration --launch-profile http
```

O backend de desenvolvimento utiliza SQLite e o endereço `http://localhost:5080`. O frontend em desenvolvimento pode conectar-se ao hub local sem configurar uma instância Azure.

Para conectar o frontend a uma instância remota do backend, configure a variável de ambiente `VITE_COLLABORATION_URL` com a URL HTTPS completa do hub SignalR:

```env
VITE_COLLABORATION_URL=https://SEU-BACKEND/hubs/laboratory
```

Essa variável pode ser definida em um arquivo `.env.local` na raiz do projeto. **Não inclua credenciais ou segredos nesse arquivo versionado.**

> O backend precisa estar acessível e permitir a origem do frontend nas configurações de CORS. Caso contrário, utilize o modo local.

### Build de produção

```bash
npm run build
```

O Vite gera os arquivos de distribuição na pasta `dist/`.

## ☁️ Publicação no Azure

O projeto utiliza dois serviços de hospedagem:

- **Azure Static Web Apps:** entrega dos arquivos estáticos do frontend.
- **Azure App Service:** execução do backend ASP.NET Core e do hub SignalR.

O banco de dados utiliza **Azure SQL**, e o **GitHub Actions** automatiza o processo de publicação.

**Aplicação publicada:** https://purple-water-0ebaab710.3.azurestaticapps.net/

### Infraestrutura e release

| Componente | Configuração de produção |
| --- | --- |
| Frontend | Static Web Apps Free |
| Backend | App Service F1 |
| Banco | Azure SQL gratuito, serverless, auto-pause de 60 minutos |
| Release | 2.2.0 |
| Protocolo colaborativo | 14 |
| Schema JSON | 2 |
| Migrations | 12 |

A publicação coordenada utiliza o mesmo commit para frontend e backend. O CI verifica builds e testes; a implantação é disparada explicitamente após a preparação do banco. As migrations automáticas ficam desativadas em produção.

[Manifesto da release](https://purple-water-0ebaab710.3.azurestaticapps.net/release.json) · [Workflow da publicação 2.2.0](https://github.com/GustavoTessaro/laboratorio-webgl-3d/actions/runs/47917171560)

## 🧪 Testes e validação

Durante o desenvolvimento, foram realizados testes de build e verificações funcionais da aplicação, incluindo cenários com dois navegadores conectados simultaneamente à mesma sala.

Entre os comportamentos verificados estão a criação e a edição de objetos, a sincronização das alterações entre participantes e a recuperação da cena ao atualizar a página.

| Suíte | Testes aprovados |
| --- | ---: |
| JavaScript | 197 |
| .NET | 99 |
| **Total** | **296** |

Para executar os testes e builds localmente:

```bash
node --test
npm run build
dotnet build backend/Laboratorio.Collaboration.Tests --configuration Release
dotnet test backend/Laboratorio.Collaboration.Tests --configuration Release --no-build
```

A validação incluiu SQLite, SQL Server Express, navegadores independentes e cenários de sincronização, concorrência, reconexão, importação e exportação. Em produção, os três transportes SignalR foram efetivamente exercitados.

Para validar apenas o build do frontend:

```bash
npm run build
```

## ⚠️ Estado atual e limitações conhecidas

A versão 2.2.0 está publicada. Conforme os relatórios de validação disponíveis em 08/12/2026:

- O modo individual está validado para a demonstração acadêmica.
- A validação em produção confirmou ingresso por link, editores gráficos colaborativos, materiais, texturas, UV e shaders compartilhados, além de transições entre gravidade e trajetória.
- O limite de dez registros temporários persistidos inclui registros retidos após encerramento. A limpeza oportunista liberou capacidade em produção.
- Os chats Global e da Sala estão habilitados em produção. O piloto confirmou envio e recebimento, isolamento entre os canais e recuperação do histórico após reconexão.
- A infraestrutura gratuita está sujeita a quotas e à latência de retomada do banco serverless. Não há garantia de capacidade para uma turma inteira.
- Testes em GPU física, dispositivos móveis reais, leitores de tela e revisão humana das traduções permanecem pendentes na matriz formal.

## 📚 Contexto acadêmico

Este projeto foi desenvolvido no contexto de estudos de **Computação Gráfica**, reunindo conceitos como geometria tridimensional, transformações, materiais, iluminação, renderização em tempo real e interação com objetos em um ambiente web.

### Conceitos trabalhados

| Conceito | Aplicação prática |
| --- | --- |
| Geometria tridimensional | Primitivas, Revolução e Extrusão |
| Álgebra linear | Vetores, matrizes e transformações locais e globais |
| Projeção | Câmeras perspectiva e ortográfica |
| Renderização | WebGL, materiais, texturas, iluminação e GLSL |
| Animação | Rotação, curvas paramétricas e partículas |
| Simulação | Integração numérica, gravidade e restituição |
| Interação | Seleção, gizmos, editores gráficos e inspeção |

### Utilização didática

O autor autoriza o professor da disciplina a utilizar o projeto nas próximas turmas como ferramenta de estudo, ensino e demonstração dos conceitos de Computação Gráfica. Essa autorização reflete o propósito educacional do laboratório e não constitui uma licença geral de software.

### Documentação técnica

- [PRD da V2.2](docs/prd-v2.2.md)
- [TDD da V2.2](docs/tdd-v2.2.md)
- [Plano de implementação e evidências](docs/implementation-plan-v2.2.md)
- [Validação acadêmica](docs/academic-validation-v2.md)
- [Créditos das texturas](docs/texture-assets.md)
- [Documentação dos modelos 3D](docs/modelos-3d.md)

As texturas de referência provenientes do ambientCG são disponibilizadas sob CC0. Consulte a documentação dos assets para os créditos específicos.

## 👨‍💻 Autor

**Gustavo Tessaro**

[![GitHub](https://img.shields.io/badge/GitHub-GustavoTessaro-181717?style=flat-square&logo=github)](https://github.com/GustavoTessaro)

---

<div align="center">

**Laboratório WebGL 3D** · Computação Gráfica, interatividade e colaboração em tempo real.

</div>

<div align="center">

## ⭐ Se este projeto foi útil para você, considere deixar uma estrela no repositório!

</div>

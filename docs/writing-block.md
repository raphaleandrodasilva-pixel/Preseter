# PRESETER — ROADMAP DE EVOLUÇÃO E MELHORIAS

## 1. Objetivo

Evoluir o Preseter para uma plataforma profissional de performance musical ao vivo, priorizando:

- Qualidade e estabilidade do motor de áudio.
- Eficiência no gerenciamento de memória.
- Evolução do sampler.
- Compatibilidade com plugins.
- Gerenciamento de instrumentos e bibliotecas.
- Confiabilidade na troca de patches.
- Melhor experiência de utilização.
- Facilidade de manutenção e expansão do código.

**IMPORTANTE:** Antes de implementar qualquer funcionalidade, analisar o código existente. Não duplicar recursos que já estejam implementados.

## 2. Motor de áudio

### 2.1 Otimização do processamento

Auditar o motor de áudio e identificar possíveis gargalos.

- Reduzir consumo de CPU.
- Reduzir latência.
- Evitar alocações dinâmicas de memória durante o processamento.
- Evitar operações de disco na thread de áudio.
- Melhorar gerenciamento de buffers.
- Garantir segurança nas operações entre threads.
- Melhorar comportamento em situações de alta polifonia.

### 2.2 Gerenciamento de vozes

- Voice stealing inteligente.
- Priorização de notas sustentadas.
- Liberação correta de vozes.
- Prevenção de notas presas.
- Gerenciamento eficiente de polifonia.
- Monitoramento de vozes ativas.

### 2.3 Monitoramento

Criar um sistema de diagnóstico com:

- Consumo de CPU.
- Memória utilizada.
- Latência de áudio.
- Tamanho dos buffers.
- Número de vozes ativas.
- Número de samples carregados.
- Indicadores de sobrecarga.

## 3. Sampler e gerenciamento de samples

### 3.1 Compatibilidade

Auditar e melhorar o suporte aos formatos:

- WAV PCM 16-bit.
- WAV PCM 24-bit.
- WAV PCM 32-bit.
- WAV Float.
- SF2.
- SFZ.

Preservar a resolução original sempre que possível.

### 3.2 Gerenciamento de memória

- Carregamento sob demanda.
- Descarregamento de samples não utilizados.
- Cache inteligente.
- Identificação de samples duplicados.
- Monitoramento de memória.
- Pré-carregamento de regiões utilizadas.
- Proteção contra falta de memória.

### 3.3 Reprodução

Auditar e melhorar:

- Interpolação.
- Looping.
- Start e End.
- Attack e Release.
- Ajuste de ganho.
- Transposição.
- Pitch.
- Pan.
- Velocity.
- Crossfade.

### 3.4 Editor de instrumentos

Desenvolver gradualmente:

- Visualização de samples.
- Visualização de regiões de teclado.
- Edição de zonas de notas.
- Configuração de faixas de velocity.
- Ajuste individual de volume.
- Configuração de loops.
- Configuração de envelopes.
- Organização de camadas.

## 4. Gerenciamento de Concerts, Sets e Patches

Auditar e aperfeiçoar a organização de apresentações.

### 4.1 Troca de patches

- Preparação antecipada do próximo patch.
- Carregamento em segundo plano.
- Troca sem interrupções perceptíveis.
- Preservação opcional das caudas de efeitos.
- Liberação correta de instrumentos anteriores.
- Prevenção de notas presas.

### 4.2 Persistência

- Salvamento automático.
- Recuperação após encerramento inesperado.
- Validação de arquivos.
- Migração de versões antigas.
- Identificação de recursos ausentes.
- Backup de Concerts.

Preservar compatibilidade com projetos existentes.

## 5. Sistema MIDI

Revisar toda a implementação MIDI.

- Detecção de dispositivos.
- Conexão e desconexão.
- Mapeamento de controles.
- MIDI Learn.
- Program Change.
- Control Change.
- Pitch Bend.
- Aftertouch.
- Sustain.
- Divisão de teclado.
- Transposição.
- Filtros de canais MIDI.

### Gerenciador MIDI

Desenvolver uma interface centralizada para visualizar dispositivos, configurar entradas e saídas, associar controles, monitorar mensagens e salvar configurações por Concert ou Patch.

## 6. Plugins e efeitos

Auditar a hospedagem de plugins VST3 e LV2.

- Descoberta de plugins.
- Carregamento e descarregamento.
- Persistência de parâmetros.
- Recuperação de estado.
- Tratamento de falhas.
- Compatibilidade de versões.
- Roteamento de áudio e MIDI.

### Sistema de efeitos

Aperfeiçoar:

- Cadeias de efeitos.
- Efeitos em série.
- Efeitos em paralelo.
- Auxiliares.
- Sends e Returns.
- Controle de volume.
- Pan.
- Mute e Solo.
- Medidores de sinal.

Garantir que falhas em um plugin não comprometam todo o motor de áudio.

## 7. Interface e experiência do usuário

Priorizar a utilização durante apresentações.

- Navegação rápida entre Concerts.
- Visualização clara dos Patches.
- Identificação de instrumentos ativos.
- Indicadores de MIDI.
- Indicadores de áudio.
- Controles acessíveis.
- Interface adaptável a diferentes resoluções.
- Melhor organização das configurações.

### Tela de performance

Desenvolver uma visualização específica para apresentações ao vivo, com identificação do Patch atual, próximo Patch, controles MIDI, volume geral, medidores de áudio e navegação por teclado ou controlador MIDI.

## 8. Estabilidade e confiabilidade

Realizar uma auditoria geral.

Verificar:

- Vazamentos de memória.
- Condições de corrida.
- Deadlocks.
- Falhas durante carregamento.
- Falhas durante descarregamento.
- Problemas de concorrência.
- Travamentos relacionados a plugins.
- Interrupções de áudio.
- Falhas na persistência de dados.

Implementar logs técnicos e recuperação de falhas.

## 9. Testes automatizados

Criar testes para:

- Carregamento de samples.
- Reprodução.
- Interpolação.
- Looping.
- Voice stealing.
- Polifonia.
- MIDI.
- Sustain.
- Troca de patches.
- Carregamento de plugins.
- Persistência de configurações.
- Gerenciamento de memória.
- Roteamento de áudio.

Criar benchmarks repetíveis.

## 10. Infraestrutura e manutenção

Revisar:

- Estrutura do código.
- Dependências.
- CMake.
- JUCE.
- Rust.
- Electron.
- React.
- TypeScript.
- Processo de compilação.

Corrigir inconsistências entre documentação e dependências reais.

Melhorar CI para compilação C++, verificação TypeScript, testes automatizados e builds Windows/Linux.

## 11. Priorização

### P0 — Qualidade e estabilidade

1. Auditoria do motor de áudio.
2. Segurança da thread de áudio.
3. Gerenciamento de memória.
4. Gerenciamento de vozes.
5. Correção de problemas críticos.
6. Testes automatizados básicos.

### P1 — Sampler

1. Compatibilidade de formatos.
2. Otimização de carregamento.
3. Cache inteligente.
4. Gerenciamento de bibliotecas.
5. Melhorias de reprodução.
6. Editor de instrumentos.

### P2 — Performance ao vivo

1. Troca de patches.
2. Pré-carregamento.
3. Melhorias MIDI.
4. Persistência.
5. Recuperação de falhas.

### P3 — Plugins e efeitos

1. Estabilidade VST3/LV2.
2. Gerenciamento de estado.
3. Roteamento.
4. Cadeias de efeitos.
5. Monitoramento.

### P4 — Interface e experiência

1. Tela de performance.
2. Gerenciador MIDI.
3. Diagnóstico.
4. Melhorias de navegação.
5. Refinamento visual.

## 12. Diretrizes para o OpenCode

Antes de iniciar:

1. Analisar a arquitetura existente.
2. Identificar funcionalidades já implementadas.
3. Identificar problemas reais.
4. Verificar dependências entre módulos.
5. Apresentar diagnóstico técnico e plano de execução.

Durante o desenvolvimento:

- Não reescrever módulos funcionais sem necessidade.
- Não duplicar funcionalidades.
- Preservar compatibilidade.
- Não comprometer a thread de áudio.
- Preferir alterações pequenas e testáveis.
- Documentar alterações importantes.

Ao concluir cada etapa:

1. Executar os testes.
2. Verificar a compilação.
3. Analisar possíveis regressões.
4. Documentar os arquivos modificados.
5. Apresentar resultados e limitações.

Não marcar funcionalidades como concluídas sem implementação e validação.

## Resultado esperado

Transformar o Preseter em uma plataforma robusta, modular e confiável de performance musical.

A prioridade não é simplesmente adicionar funcionalidades, mas melhorar a qualidade técnica do que já existe.

O Preseter deve oferecer excelente qualidade de áudio, baixa latência, alto desempenho, gerenciamento eficiente de memória, compatibilidade com bibliotecas de samples, suporte confiável a plugins e estabilidade durante apresentações.
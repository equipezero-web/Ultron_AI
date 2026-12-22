# Prime Neural Core — laboratório visual original
Projeto independente em Godot 4, renderizador Compatibility, com esfera neural 3D, núcleo pulsante, anéis orbitais e rotação por toque ou mouse. Não acessa dispositivos, dados pessoais nem rede.

## Executar
Abra `project.godot` no editor Godot 4 e pressione F6/F5. Ou execute:
```
godot --path godot/prime-neural-core
```

## Próxima integração web
Instale os templates de exportação da mesma versão do editor, crie um preset Web sem suporte a threads e exporte para uma pasta isolada. O navegador precisa de WebAssembly e WebGL 2. O laboratório ainda não está exportado ou embutido em Prime; o visual atual do Prime é CSS e não depende de Godot. No futuro, a ponte deverá aceitar apenas estados visuais, sem acesso à memória, inteligência, tokens ou dispositivos; mantenha o fallback CSS.
Documentação oficial: https://docs.godotengine.org/pt-br/4.x/tutorials/export/exporting_for_web.html

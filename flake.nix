{
  description = "Llave";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
        };

        packages = [
          pkgs.nodejs
          pkgs.pnpm
          pkgs.lefthook
          pkgs.vtsls
        ];
      in
      {
        devShells.default = pkgs.mkShell {
          inherit packages;
          shellHook = ''
            lefthook install
            echo -e "\033[1;32m✔ llave environment active.\033[0m"
          '';

        };

      }
    );
}

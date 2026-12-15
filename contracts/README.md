# FHEVM Foundry Template

A Foundry template for Solidity contracts that use Fully Homomorphic Encryption (FHE) with the FHEVM protocol by Zama.

The example contract, `FHECounter`, can be deployed on any live chain where Zama FHEVM is supported.

## Run the tests

You need [Foundry](https://www.getfoundry.sh/introduction/installation) (tested with 1.5.1).

```bash
git clone https://github.com/zama-ai/fhevm-foundry-template.git
cd fhevm-foundry-template
forge soldeer install
forge test
```

The tests use [`@fhevm/forge`](https://github.com/zama-ai/fhevm-forge): they run the FHEVM protocol inside the test,
with no network.

## Documentation

- [FHEVM documentation](https://docs.zama.org/homepage)
- [Foundry quickstart](https://docs.zama.org/protocol/solidity-guides/foundry/quickstart)

## License

BSD-3-Clause-Clear. See [LICENSE](LICENSE).

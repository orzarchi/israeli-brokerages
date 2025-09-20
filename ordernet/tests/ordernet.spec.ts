import fs from "fs/promises";
import path from "path";
import OrdernetEventGenerator from "../../src/ordernet/OrdernetEventGenerator";
import OrdernetPortfolioBuilder, {
  OrdernetPortfolioBuilderOptions,
} from "../../src/ordernet/OrdernetPortfolioBuilder";
import OrdernetFileLoader from "../../src/ordernet/OrdernetFileLoader";
import FileTransaction from "../../src/ordernet/FileTransaction";

const fixturesRoot = path.resolve(__dirname, "fixtures/ordernet");

async function readTransactions(filename: string): Promise<FileTransaction[]> {
  const loader = new OrdernetFileLoader();
  const buffer = await fs.readFile(path.join(fixturesRoot, filename));
  return loader.loadFile(filename, buffer);
}

function createPortfolioBuilder(options: OrdernetPortfolioBuilderOptions = {}) {
  const eventGenerator = new OrdernetEventGenerator({
    onNewStockName: options.onNewStockName,
  });
  return new OrdernetPortfolioBuilder(eventGenerator, options);
}

async function loadPortfolioFromFiles(
  filenames: string[],
  options: OrdernetPortfolioBuilderOptions = {}
) {
  const builder = createPortfolioBuilder(options);
  const transactionsByFile = await Promise.all(
    filenames.map((filename) => readTransactions(filename))
  );

  const mergedTransactions = transactionsByFile.reduce<FileTransaction[]>(
    (accumulated, current) => {
      const [, merged] = builder.mergeTransactionSets(current, accumulated);
      return merged;
    },
    []
  );

  const iterator = builder.getOrdernetPortfolioIterator(mergedTransactions);
  const portfolio = iterator.advanceToNow().portfolio;

  return { portfolio, transactions: mergedTransactions, iterator };
}

async function ensureFilesMatch(
  filenames: string[],
  snapshotName?: string,
  skipBalanceMatch?: boolean
) {
  const { portfolio, transactions } = await loadPortfolioFromFiles(filenames);

  expect(transactions.length).toBeGreaterThan(0);

  if (!skipBalanceMatch) {
    const lastBalance = transactions[transactions.length - 1].balance;
    expect(portfolio.balance.get().toString()).toEqual(lastBalance.toString());
  }

  const snapshotPath = snapshotName
    ? path.join(__dirname, "__file_snapshots__", snapshotName)
    : undefined;
  expect(portfolio).toMatchFileSnapshot(snapshotPath);
}

describe("Portfolio builder", () => {
  describe("set2 IsIdaGXgjmS8UkJaRK7o (tom)", () => {
    it("all", async () => {
      await ensureFilesMatch(
        ["set2.json"],
        "Portfolio-builder-set2-IsIdaGXgjmS8UkJaRK7o-(tom)-all-1"
      );
    });
  });
});

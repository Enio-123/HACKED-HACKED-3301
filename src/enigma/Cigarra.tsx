import { CIGARRA } from './arte/cigarra';

/** A cigarra em três peças, com dobradiça nas asas. `canto` acende e faz as asas tremerem. */
export function Cigarra({ canto = false, className = '' }: { canto?: boolean; className?: string }) {
  const peca = (d: string, classe: string) => (
    <svg className={classe} viewBox="0 0 1296 484" aria-hidden="true">
      <path fillRule="evenodd" d={d} />
    </svg>
  );
  return (
    <div className={`cigarra ${canto ? 'cantando' : ''} ${className}`} role="img" aria-label="A cicada with its wings open">
      {peca(CIGARRA.esquerda, 'asa asa-e')}
      {peca(CIGARRA.direita, 'asa asa-d')}
      {peca(CIGARRA.corpo, 'corpo')}
    </div>
  );
}

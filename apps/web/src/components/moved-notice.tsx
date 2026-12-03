import { Link } from 'react-router';

/** Says what happened to a bid whose card has moved to the other page, with a link there (decision 128). */
export function MovedNotice({ message, to, link }: { message: string; to: string; link: string }) {
  return (
    <p role="status" className="text-green-800">
      {message} <Link to={to} className="text-primary underline">{link}</Link>
    </p>
  );
}
